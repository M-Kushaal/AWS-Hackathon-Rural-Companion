// Rural AI Companion on AWS, sized for the Free Tier plus credits.
//   CloudFront  -> S3 (the built web app)      static files, HTTPS
//   CloudFront  -> Lambda function URL (/api/*) the same API as the local dev server
//   Lambda      -> Amazon Bedrock               answers, translation, document and photo reading
//   Lambda      -> DynamoDB                     last saved mandi price report per state
//   EventBridge -> Lambda every 30 minutes      keeps the price snapshot fresh
//   CloudWatch logs (1 week) and an error alarm; AWS Budgets alert by email
// API keys are read at runtime from SSM Parameter Store (SecureString), never stored in this template.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Aws, Stack, Duration, RemovalPolicy, CfnOutput } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as budgets from 'aws-cdk-lib/aws-budgets';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.join(here, '..', '..', 'app');
const SECRETS_PREFIX = '/rural-companion/';

export class RuralCompanionStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const modelId = this.node.tryGetContext('bedrockModelId');
    const budgetEmail = this.node.tryGetContext('budgetEmail'); // pass with -c budgetEmail=you@example.com
    const budgetUsd = Number(this.node.tryGetContext('budgetUsd') || 5);

    // Price snapshots: one small item per state.
    const table = new dynamodb.Table(this, 'Snapshots', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expiresAt',
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const logGroup = new logs.LogGroup(this, 'ApiLogs', {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const api = new NodejsFunction(this, 'Api', {
      entry: path.join(APP_DIR, 'server', 'lambda.mjs'),
      depsLockFilePath: path.join(APP_DIR, 'package-lock.json'),
      projectRoot: APP_DIR,
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      reservedConcurrentExecutions: 10,
      timeout: Duration.seconds(60),
      logGroup,
      environment: {
        AI_PROVIDER: 'bedrock',
        TRUST_CLOUDFRONT: 'true',
        BEDROCK_MODEL_ID: modelId,
        SNAPSHOT_TABLE: table.tableName,
        SECRETS_PREFIX,
        AI_LIMIT_PER_MIN: '20',
        AI_GLOBAL_LIMIT_PER_MIN: '60',
      },
      bundling: {
        format: OutputFormat.ESM,
        target: 'node22',
        externalModules: [], // bundle the AWS SDK clients so the Converse API version is known
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
    });
    table.grantReadWriteData(api);
    api.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
        resources: ['*'], // cross-region inference profiles route to models in several regions
      })
    );
    api.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParametersByPath'],
        resources: [`arn:aws:ssm:${this.region}:${this.account}:parameter${SECRETS_PREFIX.replace(/\/$/, '')}`],
      })
    );

    const apiUrl = api.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.AWS_IAM });

    // Refresh prices every 30 minutes, so the saved report is never far behind.
    new events.Rule(this, 'PriceRefresh', {
      schedule: events.Schedule.rate(Duration.minutes(30)),
      targets: [new targets.LambdaFunction(api, { event: events.RuleTargetInput.fromObject({ refresh: 'prices' }) })],
    });

    new cloudwatch.Alarm(this, 'ApiErrors', {
      metric: api.metricErrors({ period: Duration.minutes(5) }),
      threshold: 5,
      evaluationPeriods: 1,
      alarmDescription: 'The API Lambda failed 5 or more times in 5 minutes',
    });

    // Web app: private bucket, served only through CloudFront.
    const site = new s3.Bucket(this, 'Site', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const cdn = new cloudfront.Distribution(this, 'Cdn', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(site),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        compress: true,
      },
      additionalBehaviors: {
        '/api/*': {
          origin: origins.FunctionUrlOrigin.withOriginAccessControl(apiUrl, { readTimeout: Duration.seconds(60) }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200, // includes India edge locations
    });
    // This CDK version adds InvokeFunctionUrl. Lambda now also requires InvokeFunction.
    const invokePermission = new lambda.CfnPermission(this, 'AllowCloudFrontInvokeViaUrl', {
      action: 'lambda:InvokeFunction',
      functionName: api.functionArn,
      principal: 'cloudfront.amazonaws.com',
      sourceArn: `arn:${Aws.PARTITION}:cloudfront::${Aws.ACCOUNT_ID}:distribution/${cdn.distributionId}`,
    });
    invokePermission.addPropertyOverride('InvokedViaFunctionUrl', true);

    new s3deploy.BucketDeployment(this, 'DeploySite', {
      sources: [s3deploy.Source.asset(path.join(APP_DIR, 'dist'))],
      destinationBucket: site,
      distribution: cdn,
      distributionPaths: ['/*'],
    });

    if (budgetEmail) {
      new budgets.CfnBudget(this, 'MonthlyBudget', {
        budget: { budgetType: 'COST', timeUnit: 'MONTHLY', budgetLimit: { amount: budgetUsd, unit: 'USD' } },
        notificationsWithSubscribers: [
          {
            notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold: 80 },
            subscribers: [{ subscriptionType: 'EMAIL', address: budgetEmail }],
          },
          {
            notification: { notificationType: 'FORECASTED', comparisonOperator: 'GREATER_THAN', threshold: 100 },
            subscribers: [{ subscriptionType: 'EMAIL', address: budgetEmail }],
          },
        ],
      });
    }

    new CfnOutput(this, 'SiteUrl', { value: `https://${cdn.distributionDomainName}`, description: 'The live app' });
    new CfnOutput(this, 'ApiFunctionName', { value: api.functionName });
    new CfnOutput(this, 'SecretsPrefix', { value: SECRETS_PREFIX });
  }
}
