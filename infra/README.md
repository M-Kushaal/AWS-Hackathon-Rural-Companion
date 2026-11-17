# Deploying Rural AI Companion to AWS

One CDK stack, sized for the Free Tier plus credits.

| Part | AWS service | Why |
|---|---|---|
| Web app (HTML, JS, data files) | S3 (private) + CloudFront | HTTPS, fast in India, 1 TB/month always free |
| API (`/api/*` on the same address) | Lambda (Node 22, arm64) + function URL behind CloudFront | Same code as the local server; 1M requests/month free |
| Answers, translation, photo and document reading | Amazon Bedrock, Claude Haiku 4.5 | Model calls stay inside AWS; paid from credits, cents per day at demo volume |
| Last saved mandi report per state | DynamoDB (on demand) | Shown when the daily AGMARKNET feed is empty or down |
| Price refresh every 30 minutes | EventBridge rule → Lambda | Keeps the saved report current |
| Logs and errors | CloudWatch Logs (1 week) + an error alarm | Debugging during the demo |
| Cost guard | AWS Budgets, $5 a month, email alert | No surprise bills |
| API keys | SSM Parameter Store (SecureString) | Keys never sit in code or the template |

Spoken Marathi uses Gemini text-to-speech, because Amazon Polly has no Marathi voice. Without a Gemini key the app
falls back to the browser's Hindi voice for Marathi text.

## Once: tools and account

1. Install the AWS CLI v2 and Node.js 22.
2. In the AWS console, create an IAM user or SSO profile for yourself, then run `aws configure` (region `ap-south-1`).
3. Bedrock: open Amazon Bedrock → Model access in `ap-south-1` and enable Anthropic Claude Haiku 4.5. If your
   account is on the Free Plan and Bedrock is blocked, move to the Paid Plan (credits still apply).
4. Put the keys in Parameter Store (they are encrypted; the Lambda reads them at start-up):

   ```
   aws ssm put-parameter --name /rural-companion/data-gov-key --type SecureString --value "YOUR_DATA_GOV_KEY"
   aws ssm put-parameter --name /rural-companion/gemini-key   --type SecureString --value "YOUR_GEMINI_KEY"
   ```

   The Gemini key is optional (Marathi speech only).
5. From the repository root, bootstrap CDK once per account and region: `cd infra && npm ci && npx cdk bootstrap`.

## Each deploy

Run from the repository root:

```bash
cd app      && npm ci && npm run build
cd ../infra  && npx cdk deploy -c budgetEmail=you@example.com
```

The output `SiteUrl` is the live URL for the submission. The first deploy takes about 10 minutes (CloudFront).

Check it:

```
curl "<SiteUrl>/api/mandi?state=Maharashtra"     # prices (live or the saved report)
aws lambda invoke --function-name <ApiFunctionName> --payload '{"refresh":"prices"}' --cli-binary-format raw-in-base64-out out.json
```

## Notes

- The Bedrock model is set in `cdk.json` (`bedrockModelId`). The default is the global cross-region profile for
  Claude Haiku 4.5. If the console lists a different ID for your region, change it there and redeploy.
- The API allows 20 AI requests per minute per client; a Budgets email arrives at 80% of $5 and when the month is
  forecast to go over.
- `npx cdk destroy` removes everything, including the bucket and the table.
- Local development from the repository root: `cd app && npm run dev`, with keys in `app/.env` (see [the main README](../README.md)).
