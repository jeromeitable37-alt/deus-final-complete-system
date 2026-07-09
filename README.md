# DEUS Final Complete Clan System

This is the final enhanced DEUS Esports / CODM clan website system.

## Included features

### Public website
- DEUS branded landing page using your real logo
- About section
- Public roster preview
- Announcements
- Match schedules
- Gallery
- Squads/teams
- Tryout/join section
- Messenger/Facebook/Instagram in-app browser warning

### Authentication
- Google/Gmail login using Firebase Authentication
- Admin and member role separation
- First admin is controlled by `NEXT_PUBLIC_ADMIN_EMAILS`

### Member side
- Member dashboard
- Profile editor
- IGN, display name, game role, rank, bio
- Profile photo upload or image URL fallback
- Tryout application form
- View announcements
- View matches
- View gallery
- View squads
- Clan chat/messages panel
- Roster page

### Admin side
- Admin overview
- Website text/theme editor
- Logo/cover/banner/default avatar editor
- Announcements add/delete
- Matches add/delete
- Gallery add/delete
- Squads add/delete
- Tryout application management
- Member approval system: pending, active, banned
- Promote/demote admin/member
- Delete/moderate chat messages

## Folder structure

```txt
app/
  layout.jsx
  page.jsx
  globals.css
lib/
  firebase.js
public/
  deus-logo-real.jpg
  deus-logo.svg
  deus-hero.svg
  default-avatar.svg
firestore.rules
storage.rules
.env.example
package.json
next.config.js
vercel.json
```

## Local setup

1. Install Node.js LTS.
2. Open this folder in VS Code.
3. Rename `.env.example` to `.env.local`.
4. Put your Firebase config in `.env.local`.
5. Run:

```bash
npm install
npm run dev
```

6. Open:

```txt
http://localhost:3000
```

## Test build before GitHub/Vercel

```bash
npm run build
```

If build works locally, then push to GitHub.

## GitHub upload

```bash
git init
git status
git add .
git commit -m "Final DEUS complete system"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
git push -u origin main
```

Before pushing, `git status` should NOT show:

```txt
node_modules
.next
.env.local
.env
.vercel
```

## Vercel settings

Use these settings:

```txt
Framework Preset: Next.js
Root Directory: ./
Build Command: npm run build
Install Command: npm install
Output Directory: leave blank/default
```

Add all `.env.local` values to Vercel Environment Variables.

## Firebase setup

Enable:
- Authentication > Google Sign-in
- Cloud Firestore
- Firebase Storage

Publish:
- `firestore.rules` in Firestore Rules
- `storage.rules` in Storage Rules

Then add your Vercel domain in:

```txt
Firebase > Authentication > Settings > Authorized domains
```

Example:

```txt
your-site.vercel.app
```

Do not include `https://`.

## Important for members

Members must open the website in Safari or Chrome, not Messenger/Facebook in-app browser, because Google blocks login inside some embedded browsers.
