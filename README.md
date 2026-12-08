# 週末去哪玩｜全台免費展覽與親子活動全自動網站

這個專案每天會自動從**中華民國文化部 iCulture 開放資料**抓取最新活動，自動過濾過期資料，並標記「免費」與「本週末可去」。

## 零成本 5 分鐘上線＋全自動每日更新步驟

### 1. 本機預覽（選做）
```powershell
cd d:\專案們\money\auto-site
npm run fetch
npm run preview
```
打開瀏覽器前往 `http://localhost:3000` 即可看到完整網站。

### 2. 放上 GitHub（開啟每日自動排程）
1. 免費註冊一個 [GitHub](https://github.com/) 帳號，建立一個新的 Repository（例如 `tw-free-events`）。
2. 把整個 `auto-site/` 資料夾上傳（push）到這個 Repository。
3. 裡面的 `.github/workflows/daily-update.yml` 已經設定好**每天台灣時間早上 06:00 自動抓取官方最新活動並更新檔案**，之後你完全不用動手！

### 3. 免費部署到 Netlify
1. 免費註冊 [Netlify](https://www.netlify.com/)（直接用 GitHub 登入最快）。
2. 點 **Add new site → Import an existing project → GitHub**，選擇你的 `tw-free-events`。
3. Netlify 會自動讀取 `netlify.toml`，直接點 **Deploy site** 就上線了！
4. 以後每天早上 GitHub Actions 更新資料後，Netlify 會**自動重新發布最新網站**。

### 4. 之後如何開始收廣告費？
1. 上線後到 [Google Search Console](https://search.google.com/search-console) 提交你的網站與 `sitemap.xml`，讓 Google 開始收錄。
2. 等網站穩定運作 1～2 個月開始有搜尋流量後，花約 NT$300/年 買一個網域（如 Cloudflare Registrar / Namecheap）綁到 Netlify，並申請 **Google AdSense**。
3. 審核通過後，把 AdSense 的程式碼貼到 `public/index.html` 預留的註解位置即可開始累積被動廣告收入。
