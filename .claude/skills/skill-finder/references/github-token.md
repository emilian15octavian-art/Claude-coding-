# A Free GitHub Token, Click By Click

Checked 2026-12-07 against GitHub's help page "Managing your personal access tokens", section "Creating a fine-grained personal access token": https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens

What it adds: a second library, because GitHub only lets a search look inside every public SKILL.md file when it carries a token, and 5,000 GitHub lookups an hour instead of 60, so the finder can read every file of many more skills. It is free. GitHub's page says every fine-grained token includes read-only access to all public repositories, which is all the finder needs. Give it nothing else.

One step per message. Wait for "done" after each. Never ask for the token in chat.

1. No GitHub account yet: open https://github.com/signup and make one with your email. It is free. Confirm the email GitHub sends you.
2. Signed in to GitHub, click your profile picture in the top right corner, then **Settings**. In the left sidebar, near the bottom, click **Developer settings**. Under **Personal access tokens**, click **Fine-grained tokens**, then **Generate new token**.
3. Under **Token name**, type `skill-finder`. Under **Expiration**, pick 90 days or a year.
4. Under **Repository access**, choose **Public repositories** if it is offered; otherwise choose **Only select repositories** and select none. Leave every permission as it is: none are needed.
5. Click **Generate token** at the bottom. GitHub shows the token once. Copy it.
6. Open the key file (the setup script prints the exact way to open it on your computer), paste the token right after `GITHUB_TOKEN=` with no spaces, save, and close it. Say done.

Proof: `finder.py check` says the token is set and shows 5,000 lookups an hour.

If the screen looks different, ask what they see and match it to these steps. When the token expires, searches go back to the basic way and say so. Make a new one the same way and replace the line.
