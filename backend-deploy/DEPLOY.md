# 🚀 Quick Deployment Guide

## Step-by-Step Instructions

### 1️⃣ Download This Folder
Download the entire `backend-deploy` folder to your computer.

### 2️⃣ Compress Into ZIP
- **Windows:** Right-click folder → "Send to" → "Compressed (zipped) folder"
- **Mac:** Right-click folder → "Compress"
- **Linux:** `zip -r quickplypro-backend.zip backend-deploy/`

### 3️⃣ Upload to Render

Go to https://dashboard.render.com/

**Create New Web Service:**
1. Click "New +" button
2. Select "Web Service"
3. Choose "Upload" (or connect to Git if you prefer)
4. Upload the ZIP file

**Configure Settings:**

**Build Command:**
```
npm install && npm run build
```

**Start Command:**
```
npm start
```

### 4️⃣ Set Environment Variables

Click "Environment" tab and add:

**Minimum Required:**
```
DATABASE_URL = (your database connection string)
JWT_SECRET = (generate a random 32+ character string)
SESSION_SECRET = (generate a random 32+ character string)
NODE_ENV = production
```

**Optional (add as needed):**
```
OPENAI_API_KEY = sk-proj-...
FACEBOOK_APP_SECRET = ...
TELEGRAM_BOT_TOKEN = ...
```

See `.env.example` file for complete list.

### 5️⃣ Deploy!

Click "Create Web Service" and wait 3-5 minutes.

Your backend will be live at:
```
https://your-service-name.onrender.com
```

### ✅ Test Your Deployment

Visit in browser:
```
https://your-service-name.onrender.com/health
```

Should see:
```json
{"status":"ok","timestamp":"..."}
```

---

## 📋 Checklist

- [ ] Downloaded backend-deploy folder
- [ ] Created ZIP file
- [ ] Created Render account
- [ ] Uploaded ZIP to Render
- [ ] Set build command: `npm install && npm run build`
- [ ] Set start command: `npm start`
- [ ] Added DATABASE_URL environment variable
- [ ] Added JWT_SECRET environment variable
- [ ] Added SESSION_SECRET environment variable
- [ ] Clicked "Create Web Service"
- [ ] Tested /health endpoint
- [ ] Backend is working! 🎉

## 🆘 Need Help?

See `README.md` for detailed troubleshooting guide.
