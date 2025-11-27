# QuickPly Pro Backend - Deployment Package

This is a clean backend-only deployment package for QuickPly Pro, ready to upload to Render.com.

## 📁 Folder Structure

```
backend-deploy/
├── package.json          ← Backend-only dependencies
├── package-lock.json
├── tsconfig.json         ← Backend TypeScript config
├── drizzle.config.ts     ← Database configuration
├── src/                  ← All backend source code
│   ├── server.ts         ← Main server entry point
│   ├── auth/
│   ├── db/
│   ├── routes/
│   ├── services/
│   ├── socket/
│   ├── types/
│   ├── utils/
│   └── webhooks/
├── prisma/               ← Database schema
├── migrations/           ← Database migrations
└── public/               ← Static files (widget.js)
```

## 🚀 Deployment Instructions for Render

### Step 1: Upload to Render

1. **Compress this folder** into a `.zip` file:
   - Right-click on `backend-deploy` folder
   - Select "Compress" or "Send to > Compressed folder"
   - Name it `quickplypro-backend.zip`

2. **Go to Render Dashboard** (https://dashboard.render.com/)

3. **Create a New Web Service**:
   - Click "New +" → "Web Service"
   - Select "Deploy from Git Repository" OR "Upload"
   - If uploading manually, upload the zip file

### Step 2: Configure Render Settings

Set these in your Render service configuration:

**Basic Settings:**
- **Name:** `quickplypro-backend` (or your choice)
- **Environment:** `Node`
- **Region:** Choose closest to your users
- **Branch:** `main` (if using Git)

**Build & Deploy Settings:**
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Node Version:** `20` (or leave default)

### Step 3: Environment Variables

Add these environment variables in Render dashboard (Settings → Environment):

**Required:**
```
DATABASE_URL=postgresql://user:password@host:5432/database
PORT=5000
NODE_ENV=production
JWT_SECRET=your-secret-key-here
SESSION_SECRET=your-session-secret-here
```

**Optional (for integrations):**
```
OPENAI_API_KEY=sk-...
FACEBOOK_APP_SECRET=...
TELEGRAM_BOT_TOKEN=...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

### Step 4: Database Setup

If using Render PostgreSQL:
1. Create a PostgreSQL database in Render
2. Copy the **Internal Database URL**
3. Add it as `DATABASE_URL` environment variable
4. The migrations will run automatically on first deploy

### Step 5: Deploy

1. Click **"Create Web Service"** or **"Manual Deploy"**
2. Wait for build to complete (3-5 minutes)
3. Your backend will be live at: `https://your-service-name.onrender.com`

## 🧪 Testing Your Deployment

After deployment, test these endpoints:

1. **Health Check:**
   ```bash
   curl https://your-service-name.onrender.com/health
   ```
   Should return: `{"status":"ok","timestamp":"..."}`

2. **API Status:**
   ```bash
   curl https://your-service-name.onrender.com/api/
   ```

## 📝 Scripts Available

- `npm run dev` - Run locally for testing
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run db:push` - Push database schema changes

## ⚠️ Important Notes

1. **First deployment** may take 5-10 minutes
2. **Free tier** on Render spins down after inactivity (takes ~30s to wake up)
3. Make sure **DATABASE_URL** is set before deploying
4. The server listens on port specified by `PORT` env variable (Render sets this automatically)

## 🐛 Troubleshooting

**Error: "Cannot find module"**
- Make sure you uploaded the entire `backend-deploy` folder
- Check that `package.json` is at the root level

**Error: "ENOENT package.json"**
- The folder structure is wrong
- `package.json` must be at the top level of what you upload

**Database connection errors:**
- Verify `DATABASE_URL` is set correctly
- Check database is running and accessible
- Ensure database allows connections from Render IPs

**Build fails:**
- Check Render build logs for specific error
- Verify all dependencies are in `package.json`
- Make sure Node version is compatible (v18 or v20)

## 📞 Support

If you encounter issues:
1. Check Render logs (Dashboard → Your Service → Logs)
2. Verify all environment variables are set
3. Test locally first with `npm run dev`
