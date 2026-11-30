import test from 'node:test';
import fs from 'node:fs';
import { App } from 'aws-cdk-lib';
import { BUNDLING_STACKS } from 'aws-cdk-lib/cx-api';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { RuralCompanionStack } from '../lib/stack.mjs';

test('AWS template preserves private origins, budgets and bounded AI resources', () => {
  // Template assertions skip bundling deliberately; they do not prove that Lambda packaging succeeds.
  const context = JSON.parse(fs.readFileSync(new URL('../cdk.json', import.meta.url), 'utf8')).context;
  const app = new App({ context: { ...context, [BUNDLING_STACKS]: [], budgetEmail: 'review@example.com' } });
  const stack = new RuralCompanionStack(app, 'Review', { env: { region: 'ap-south-1' } });
  const t = Template.fromStack(stack);
  t.hasResourceProperties('AWS::Lambda::Url', { AuthType: 'AWS_IAM' });
  t.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'nodejs22.x', Architectures: ['arm64'], Timeout: 60, ReservedConcurrentExecutions: 10,
    Environment: { Variables: Match.objectLike({ AI_PROVIDER: 'bedrock', AI_GLOBAL_LIMIT_PER_MIN: '60' }) },
  });
  t.hasResourceProperties('AWS::S3::Bucket', { PublicAccessBlockConfiguration: {
    BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true,
  } });
  t.hasResourceProperties('AWS::Lambda::Permission', { Action: 'lambda:InvokeFunction', Principal: 'cloudfront.amazonaws.com', InvokedViaFunctionUrl: true });
  t.hasResourceProperties('AWS::CloudFront::Distribution', { DistributionConfig: Match.objectLike({
    CacheBehaviors: Match.arrayWith([Match.objectLike({ PathPattern: '/api/*', ViewerProtocolPolicy: 'redirect-to-https', CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad' })]),
  }) });
  t.hasResourceProperties('AWS::Events::Rule', { ScheduleExpression: 'rate(30 minutes)' });
  t.hasResourceProperties('AWS::Budgets::Budget', { Budget: Match.objectLike({ BudgetLimit: { Amount: 5, Unit: 'USD' } }) });
});
