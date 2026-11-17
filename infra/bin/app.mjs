import { App } from 'aws-cdk-lib';
import { RuralCompanionStack } from '../lib/stack.mjs';

const app = new App();
new RuralCompanionStack(app, 'RuralCompanion', {
  // Mumbai by default. Bedrock's cross-region profile serves Claude Haiku from here; change if your account needs it.
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION || 'ap-south-1' },
  description: 'Rural AI Companion: CloudFront + S3 web app, Lambda API, Bedrock, DynamoDB, EventBridge',
});
