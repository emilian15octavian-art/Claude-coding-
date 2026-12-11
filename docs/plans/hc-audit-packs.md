# HC-0 + HC-4: developer apps and audit applications (TikTok, YouTube)

Owner of the accounts: DIP (Bleeding Debts 316). Only DIP can create the apps and submit the forms. Every text below is
ready to paste; nothing here contains a secret. Keys go into admin → 🔑 Connections and keys, never into a chat.

## HC-0 · Create the apps (about 20 minutes)

### TikTok for Developers
1. https://developers.tiktok.com → log in with the band's TikTok (@emilian8one) → **Manage apps → Connect an app**.
2. App name **AI-Hive by Bleeding Debts 316**; category **Entertainment / Music**; icon: the band logo (1024 px).
3. Platform **Web**; website `https://bleedingdebts316.com`; Terms `https://bleedingdebts316.com/en/terms/`;
   Privacy `https://bleedingdebts316.com/en/privacy/` (check both links open before submitting).
4. Products: **Login Kit** + **Content Posting API** (turn on **Direct Post** as well).
   Scopes: `user.info.basic`, `video.upload`, `video.publish`.
5. Redirect URI: `https://bleedingdebts316.com/api/fans/admin/oauth/tiktok/callback`
6. Copy **Client key** + **Client secret** → admin → 🔑 → paste (slots TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET).

### Google Cloud (YouTube)
1. https://console.cloud.google.com → new project **ai-hive-bd316**.
2. APIs & Services → Library → enable **YouTube Data API v3**.
3. OAuth consent screen: External; app name **AI-Hive by Bleeding Debts 316**; support email = the band address;
   authorised domain `bleedingdebts316.com`; same privacy + terms links; scope `https://www.googleapis.com/auth/youtube.upload`
   (+ `youtube.readonly` for the read-back). Add DIP's Google account as a **test user**.
4. Credentials → Create OAuth client ID → **Web application**; redirect
   `https://bleedingdebts316.com/api/fans/admin/oauth/youtube/callback`.
5. Copy **Client ID** + **Client secret** → admin → 🔑 → paste (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET).
6. Then: **Publish app** (moves it out of "Testing"; in Testing, Google refresh tokens can expire after 7 days).

## HC-4a · TikTok app review (paste into "App review" / "Audit")

**What does your app do?**
AI-Hive is the private studio of Bleeding Debts 316, an independent two-person Christian metal band from Romania. The
band uses it to edit its own short music videos (its own songs, its own footage) and to publish them to the band's own
TikTok account at planned times. It is a first-party tool: it is used only by the band's two members, for the band's own
account. There are no other users and no public sign-up.

**How do users use the Content Posting API?**
1. In the admin page, the band member connects the band's TikTok account with Login Kit (they see TikTok's consent screen).
2. They make a video in the editor and add it to the posting queue with a caption.
3. Before publishing, the app shows TikTok's required posting screen: the creator's nickname and avatar from
   `creator_info`, the privacy options returned by TikTok (no default chosen), the interaction toggles (comment, duet,
   stitch) as TikTok allows them, the commercial-content disclosure, the caption and a preview of the video.
4. The member confirms; the app sends the video with Direct Post and shows the status returned by TikTok.
   (Until approval we use upload-to-inbox, and the member finishes the post in the TikTok app.)

**Data use:** we store only the access/refresh tokens (encrypted at rest) and the post ids/status TikTok returns. No
follower data, no profiles of other people, nothing sold or shared. The member can disconnect at any time from the admin
page, which revokes the token and deletes it.

**Demo video (record on a phone, ~2 min):** connect TikTok → consent screen → editor → add a video to the queue →
posting screen with creator info + privacy selection + toggles → confirm → status "published" → open the post in TikTok →
Disconnect.

## HC-4b · YouTube API audit (https://support.google.com/youtube/contact/yt_api_form)

- **API client:** AI-Hive by Bleeding Debts 316, project `ai-hive-bd316`.
- **Use case:** uploading the band's own Shorts and music videos to the band's own channel **DIP8ONE**
  (UCA4yMQ81RLhSIBIVfeIkLxQ) at planned times; reading back the upload status and basic statistics for the same channel.
- **Users:** the two band members only (first-party, internal tool). No third-party channels.
- **Data:** OAuth tokens encrypted at rest; video ids and upload status. No data from other channels or viewers is stored.
- **Quota:** under 20 uploads per day.
- **Compliance:** titles/descriptions are written by the band; content is the band's own music; every video declares
  altered/synthetic content when AI was used (`containsSyntheticMedia`).
- Attach: link to the admin screenshots of the queue + connections hub, privacy policy, terms.

## After approval
- TikTok: switch the Courier from inbox upload to Direct Post (one setting in admin, HC-2).
- YouTube: uploads become public; until then they stay private and the admin says so on every YouTube row.
