# Deploy Rural AI Companion and give a teammate access

Use this guide when a friend is deploying the project in their working AWS account. Your friend owns the AWS resources and bill. You get the website URL and a separate sign-in identity in that account; your own AWS account does not need to work.

The recommended split is: **friend does account setup and deployment; you test the website and receive view-only console access first.** Website access and AWS console access are different: anyone with the public site URL can use the demo without an AWS login.

Commands below use **Windows PowerShell**, Node.js 22, and the **Mumbai region `ap-south-1`**. Run each stage in order and stop if a command fails. No deployment was performed while preparing this handoff.

## 1. What your friend needs

- A working AWS account, verified payment method, and permission to create resources and IAM roles. Use a named administrator/deployment identity, rather than sharing the account owner's root login.
- Node.js **22.x** from [Node.js](https://nodejs.org/en/download), and a current [AWS CLI v2 installer](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html). The browser-login route below needs CLI **2.32.0 or newer**.
- The reviewed source ZIP supplied with this guide. It includes the current local fixes; cloning an older GitHub commit may miss them. Extract it so you have, for example, `C:\Projects\AWS\app` and `C:\Projects\AWS\infra`.
- A data.gov.in API key for live mandi prices. A Gemini API key is optional for server-generated speech. Keys are entered into AWS later, not added to the ZIP.

In PowerShell, confirm installation:

```powershell
node --version
npm --version
aws --version
```

Expected: Node starts with `v22.` and AWS CLI starts with `aws-cli/2.`. Git and Docker are not required for the ZIP-based route.

Before going further, your friend should open **Billing and Cost Management** and check their account plan, remaining credits, and payment details. A Free account plan may restrict needed Marketplace features; the owner can choose to upgrade if required. A Paid plan can charge the payment method when usage is not covered by credits. [AWS account-plan details](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html).

The deployment can create a monthly $5 budget email alert. **That is an alert, not a $5 spending cap.** It is account-wide, includes other resources in the friend's account, and billing notifications can be delayed. Agree who pays before deploying. [AWS Budgets behavior](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).

## 2. Sign the friend's computer into AWS

First open [the AWS console](https://console.aws.amazon.com/) in the friend's browser. If they do not have an account yet, they must finish account registration, email/phone verification, payment verification, and activation before deployment. Enable MFA on the account owner/root identity.

If the account has only a root login, the owner can use **IAM → Users → Create user** to create their own named deployer, enable console access, and attach `AdministratorAccess` for this account setup. That is broad access: the friend retains this identity and enrolls MFA; it is separate from your viewer identity created in step 8. Use this named identity for the CLI/browser login below. An existing authorized administrator role works too. [AWS guidance on root and administrative access](https://docs.aws.amazon.com/IAM/latest/UserGuide/getting-started-account-iam.html).

Choose **one** route. If your friend already has a working deployment profile, they can use it and skip the login setup; replace `rural-deploy` below with that profile's name.

### Route A: the friend already uses IAM Identity Center

Use their existing AWS access portal and an account role authorized to deploy this stack:

```powershell
aws configure sso --profile rural-deploy
aws sso login --profile rural-deploy
```

The wizard needs the friend's SSO start URL and SSO region. **SSO region means where their directory is hosted**, which may differ from Mumbai. Choose `ap-south-1` for the deployment profile's default region. A view-only role cannot create this stack. [AWS SSO CLI instructions](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html).

Do not create a new AWS Organization solely to follow this guide; use Route B if there is no existing SSO setup.

### Route B: a named IAM or federated console identity

Your friend uses their own authorized deployment identity. For `aws login`, that identity needs the `SignInLocalDevelopmentAccess` managed policy in addition to deployment permissions. If the account only has a root login, the owner first sets up a named deployment identity through IAM; they keep those administrator permissions themselves.

```powershell
aws login --profile rural-login --region ap-south-1
```

Finish the browser sign-in and confirm it is the friend's intended AWS account.

This project pins an older CDK CLI. To avoid depending on its support for the newer console-login format, make a second profile that receives temporary credentials through the current AWS CLI:

```powershell
aws configure set credential_process "aws configure export-credentials --profile rural-login --format process" --profile rural-deploy
aws configure set region ap-south-1 --profile rural-deploy
```

The process command belongs in the profile configuration; do not run it separately and paste its credential output into chat. No long-term access key needs to be shared. This compatibility approach is documented in [AWS browser-login and process-credential instructions](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html).

### Select the profile and verify the account

Run these in the **same PowerShell window** used for the remaining steps:

```powershell
$env:AWS_PROFILE = 'rural-deploy'
$env:AWS_REGION = 'ap-south-1'
$env:AWS_DEFAULT_REGION = 'ap-south-1'
aws sts get-caller-identity
```

The returned `Account` must match the friend's account ID. If it does not, stop and select the right profile. Existing `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_SESSION_TOKEN` environment variables can override the intended profile; use a clean shell or remove those overrides without printing their values.

Initial CDK bootstrapping provisions IAM roles and deployment storage. The deployer needs the corresponding permissions; **PowerUserAccess or ViewOnlyAccess alone is not a substitute for IAM provisioning permissions**. Your friend can use their existing authorized administrator/deployment role for this setup. [CDK bootstrapping](https://docs.aws.amazon.com/cdk/v2/guide/bootstrapping-env.html).

## 3. Check Bedrock access before deploying

Your friend does this in the **same AWS account**, with the console region set to **Mumbai**:

1. Search the console for **Amazon Bedrock** and open **Model catalog**.
2. Choose **Anthropic Claude Haiku 4.5** and open its playground.
3. Complete the Anthropic first-time-use form when prompted, using real student/project details.
4. An account administrator with the necessary AWS Marketplace permissions completes the first model enablement/subscription if prompted.
5. Send one short test question in the playground. This is a real, usage-billed model call; one successful response confirms the account can invoke it.

Current Bedrock access is generally handled through the catalog/playground and account prerequisites, rather than an old blanket “request access to every model” workflow. Haiku 4.5 still has Anthropic first-time-use requirements. [AWS model-access instructions](https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html).

The code already uses this inference profile:

```text
global.anthropic.claude-haiku-4-5-20251001-v1:0
```

It is configured in `infra/cdk.json`. AWS lists Mumbai as a supported source for this model's global inference. Global inference can route outside India; it does not promise India-only processing. Use an account-approved supported profile if residency or organization restrictions apply. [Haiku 4.5 availability and profile IDs](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-haiku-4-5.html).

Also check **Service Quotas → AWS Lambda** in Mumbai. The stack reserves concurrency of 10, and Lambda requires 100 concurrency units to remain unreserved. For a first deployment, the account needs room for that additional reservation; a new low-quota account may need a quota increase before deployment. Keep the project's cap instead of silently removing it. [Lambda reserved-concurrency rules](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html).

## 4. Add the app's keys in AWS

In the AWS console, keep **Mumbai** selected. Search for **Systems Manager**, open **Parameter Store**, then choose **Create parameter**.

Create these parameters using **Standard** tier, **SecureString** type, and the default AWS-managed key **`alias/aws/ssm`**:

| Exact parameter name | Value | Purpose |
| --- | --- | --- |
| `/rural-companion/data-gov-key` | The data.gov.in API key | Live AGMARKNET mandi prices |
| `/rural-companion/gemini-key` | The Gemini API key, if available | Server speech when an appropriate browser voice is unavailable |

Get a mandi key through your [data.gov.in](https://data.gov.in/) account. Gemini keys come from [Google AI Studio](https://aistudio.google.com/api-keys); that project also needs access/quota for the configured speech model. [Google's key setup](https://ai.google.dev/gemini-api/docs/api-key).

The Gemini parameter is optional: the deployed assistant, extraction, and crop-photo features use Bedrock. Browser speech availability varies by device.

Use Parameter Store's console value field so the keys do not enter shell history. **Do not put keys in the frontend, source ZIP, or GitHub.** A local `app/.env` file is not how this Lambda gets its secrets. Selecting a custom KMS key would require extra decryption permissions; the default key avoids that extra setup.

## 5. Install and check the reviewed code

Open PowerShell in the extracted AWS folder. Adjust the first path to the actual extraction location:

```powershell
Set-Location 'C:\Projects\AWS'
$projectRoot = (Get-Location).Path
Set-Location (Join-Path $projectRoot 'app')
npm ci
npm test
npm run build
Set-Location (Join-Path $projectRoot 'infra')
npm ci
npm test
npm run test:package
```

Do not continue past a failed command. The app checks currently include 38 Node tests and 34 parsing assertions. The package check builds the real CDK assets and exercises the packaged SDK against a local fixture; **it does not prove live AWS access and does not deploy**.

Browser checks are optional before deployment: install the browser with `npx playwright install chromium` from `app`, run `npm run preview` in another terminal, then follow the commands in [the review guide](../docs/review.md#reproduce-locally).

## 6. Bootstrap and deploy

Continue from `infra` in the authenticated PowerShell window:

```powershell
$accountId = aws sts get-caller-identity --query Account --output text
npm run bootstrap -- "aws://$accountId/ap-south-1"
npm run synth
```

Bootstrapping prepares this account/region for CDK. Synthesis builds and checks the template/assets locally. The npm scripts select the project's pinned CDK CLI; the first invocation downloads it.

Replace the example email below with the **friend's monitored budget-alert email**, then deploy:

```powershell
npm run deploy -- -c budgetEmail=friend@example.com -c budgetUsd=5 --outputs-file deployment-outputs.json
```

Review CDK's proposed permissions and confirm its deployment prompt when ready. CloudFront provisioning can take several minutes; keep the terminal open. If it fails, use the first meaningful **CloudFormation Events** error to diagnose it.

This stack creates the private S3 website, CloudFront distribution, Lambda API, Bedrock invocation role, DynamoDB table, scheduled price refresh, logs/error alarm, and the optional budget alert. You do not need EC2, SSH, a manually uploaded Lambda ZIP, or a custom domain.

On success, CDK prints outputs including:

```text
RuralCompanion.SiteUrl = https://....cloudfront.net
RuralCompanion.ApiFunctionName = ...
RuralCompanion.SecretsPrefix = /rural-companion/
```

The same outputs are in `infra/deployment-outputs.json`, or **CloudFormation → RuralCompanion → Outputs**.

## 7. Verify the real deployment

Read the outputs in PowerShell:

```powershell
$outputs = Get-Content .\deployment-outputs.json -Raw | ConvertFrom-Json
$siteUrl = $outputs.RuralCompanion.SiteUrl.TrimEnd('/')
$apiFunctionName = $outputs.RuralCompanion.ApiFunctionName
Start-Process $siteUrl
$prices = Invoke-RestMethod "$siteUrl/api/mandi?state=Maharashtra"
$prices.mode
$prices.records.Count
```

In the browser, test these in order:

1. **Assistant:** ask a short question. A real answer confirms the CloudFront POST path, Lambda, and Bedrock work together.
2. **Best mandi:** check the report date and source. `empty` can mean no reports have arrived yet; a saved report should show its date. A failed feed/key needs fixing before claiming live prices.
3. **Land records:** test manual fields, then paste a small document example and use extraction.
4. **Crop photo:** submit a small JPEG/PNG/WebP and confirm the response belongs to that photo.
5. **Marathi/Hindi and speech:** switch languages and test on the actual phone/browser, including microphone permission. Text AI and generated speech use different providers.
6. **Saved items:** save a draft/report, reload, download a backup, and check offline reopening after an online visit.

Use small test examples rather than personal land/health documents for the deployment check. Saved applications, ledger entries, and reports stay in that browser; DynamoDB holds price snapshots and the shared AI request counter, not user-account synchronization.

Use the **CloudFront SiteUrl** for the app. The raw Lambda Function URL is deliberately private to signed CloudFront access; opening it directly can return 403. The web app supplies the POST body hash automatically. A handwritten POST test without `x-amz-content-sha256` may fail even when the app works.

For errors: **Lambda → deployed API function → Monitor → View CloudWatch logs**. Also inspect CloudFormation Events for deployment failures. A CloudWatch error alarm is created, but it has no email notification action configured; the budget email is a separate alert.

## 8. Give you your own AWS sign-in

Your friend keeps their account-owner login. You need a **separate identity in their account**, not their password or AWS access key.

**If the friend already uses IAM Identity Center:** they add your email as a user, assign their AWS account and an appropriate view-only permission set, and send the AWS access portal invitation. Follow the invitation and MFA setup.

**For a small account without an existing SSO setup:** the friend can create a console IAM user:

1. Console → **IAM → Users → Create user**.
2. Choose a username, for example `kushaal-rural-viewer`, and enable AWS Management Console access. If the console recommends Identity Center, use the explicit IAM-user option for this fallback route.
3. Set a temporary console password and require a password change at first sign-in.
4. Attach **ViewOnlyAccess** for initial resource visibility. This is account-wide basic metadata visibility, not project-scoped access and not deployment rights; use a custom restricted role if the account needs narrower sharing.
5. Create the user, then arrange MFA enrollment on **your** phone. If the user cannot manage their own MFA, the account administrator must assist or grant the required self-management permissions.
6. Privately give you the account's IAM sign-in URL, username, and temporary password. Do not create an access key just for opening the console.

You sign in through the supplied IAM URL, often shaped like `https://ACCOUNT_ID.signin.aws.amazon.com/console`, choose **IAM user** if asked, change the temporary password, and finish MFA. You are not signing in with your broken personal AWS root-account email.

View-only access lets you inspect permitted resource metadata; it does not let you redeploy, read every log, decrypt secrets, or manage billing. If you later need maintenance access, your friend should assign an appropriate deployment role and you authenticate separately using the relevant CLI route above. [AWS user creation](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_users_create.html), [ViewOnlyAccess scope](https://docs.aws.amazon.com/aws-managed-policy/latest/reference/ViewOnlyAccess.html).

### What the friend sends back

- Public **SiteUrl**, AWS region `ap-south-1`, stack name `RuralCompanion`, and API function name.
- Your IAM sign-in URL/username and temporary password through a private channel, or an Identity Center invitation.
- Which features passed real tests, whether Gemini speech is configured, and who monitors the bill.
- The current source ZIP/repository revision and deployment date.

## Updating the app or stopping the demo

**Code update:** use the same account/profile/region. From the project root, build `app` again; from `infra`, run the checks, inspect `npm run synth`, and rerun the deployment command. Keep `budgetEmail` supplied on subsequent deployments if you want the alert retained.

**Changed API keys:** update the exact Parameter Store values in Mumbai. Lambda loads them on cold start, so a no-change CDK deployment is not guaranteed to reload a warm environment. Have the deployer make a Lambda configuration update to recycle environments; for example, add/change an otherwise unused `SECRETS_RELOAD_VERSION` environment variable in the function console. CDK may remove that manual marker on a later deployment.

**Pause API use:** the friend can temporarily set the API function's reserved concurrency to zero. This stops new Lambda API invocations but does not remove CloudFront/S3 or cap all account spending:

```powershell
aws lambda put-function-concurrency --function-name $apiFunctionName --reserved-concurrent-executions 0 --region ap-south-1
```

To resume, restore the project's reservation of 10 after confirming the account quota permits it.

**Remove the demo:** first download any browser-record backups you need. A later deployment may have a new URL, and browser storage does not automatically move to that new origin. Then, only when ready to take down this app:

```powershell
Set-Location (Join-Path $projectRoot 'infra')
npm run destroy
```

Confirm the intended `RuralCompanion` stack. This deletes its website bucket and DynamoDB table as configured. It does **not** delete separately created Parameter Store keys, IAM users, or the `CDKToolkit` bootstrap stack. The friend can remove unused parameters/access separately; leave shared bootstrap resources alone if other projects use them. Charges already incurred are not reversed.

## Common problems

| What happens | What to check |
| --- | --- |
| Cannot sign into your own AWS account | Use the separate IAM URL or SSO invitation from your friend; no personal-account migration is required. |
| Correct password but wrong-account/denied screen | Confirm account ID, IAM-user vs root sign-in, and the assigned permissions. |
| `aws login` is unknown | Update AWS CLI v2; this route requires at least 2.32.0. |
| `aws login` access denied | The named identity needs SignInLocalDevelopmentAccess plus its normal deployment permissions. SSO identities use the SSO route. |
| CLI identity works but CDK cannot find credentials | For browser login, use the `rural-deploy` credential-process bridge; check AWS_PROFILE and stale credential environment overrides. |
| Bedrock 403 / Marketplace / first-use error | Have the account owner complete Haiku 4.5 access in the catalog/playground, verify payment/plan, and check organization policies. More broad permissions on your viewer user are not the fix. |
| Inference profile or region error | Check `infra/cdk.json`, Mumbai, and the model's current supported profiles. Do not replace the profile ID with a bare on-demand ID blindly. |
| Reserved concurrency deployment error | Check Lambda quotas and the requirement to retain 100 unreserved units; request an increase if needed. |
| Bootstrap role/version error | Recheck account/profile/region and run the explicit bootstrap step with authorized deployment permissions. |
| API says no AI/keys or prices fail | Verify exact SSM names, SecureString values, Mumbai, and the API function's CloudWatch logs. Do not paste secrets into troubleshooting screenshots. |
| Site opens, AI fails | Inspect Lambda logs for Bedrock errors; successful hosting alone does not prove model access. |
| Direct Lambda URL gives 403 | Expected for the private origin. Test through CloudFront and the browser app. |
| 429 | Wait for the request-limit window and retry; the stack has a shared AI request limit and per-environment client limits. |
| Marathi voice fails but text works | Check Gemini speech access/quota and device/browser voices separately from Bedrock. |
| Old UI after deployment | Wait for CloudFront invalidation to complete, reload, and if needed test in a new browser profile. Export browser backups before clearing site data. |

## Message you can send your friend

> Please deploy Rural AI Companion using the reviewed ZIP and this guide. Use Mumbai, check Haiku 4.5 in Bedrock, add the Parameter Store keys, run the checks and CDK deployment, then send me the CloudFront URL. Please give me my own IAM console login or SSO invitation with view-only access first, not your root login or access keys. Keep ownership/billing with you and tell me which live features passed.
