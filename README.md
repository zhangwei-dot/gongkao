# 考公智能助手

基于 Claude AI 驱动的公务员考试智能辅导 PWA 应用。支持国考/省考行测五大模块 + 申论辅导。

## 部署方式

### 方式一：本地启动（快速体验）
```bash
cd gongkao-app
python -m http.server 8000
```
浏览器打开 `http://localhost:8000`

### 方式二：部署到静态托管
将整个 gongkao-app 文件夹上传到以下任一平台：
- **GitHub Pages**: push 到仓库，开启 Pages
- **Vercel / Netlify**: 拖拽文件夹部署
- **Cloudflare Pages**: 连接仓库自动部署

### 方式三：部署到手机（本地访问）
1. 将 gongkao-app 文件夹复制到手机
2. 使用 Android 文件管理器打开 index.html
3. 选择用 Samsung Internet 或 Chrome 打开

## 安装到三星手机主屏幕

### 使用 Samsung Internet
1. 打开部署后的网址
2. 地址栏右侧会出现 "安装" 图标（⊕）
3. 点击图标 → 确认安装
4. App 图标出现在主屏幕

### 使用 Chrome
1. 打开部署后的网址
2. 点击菜单 (⋮) → "添加到主屏幕"
3. 确认安装

## 使用说明

1. 首次使用，进入"我的"页面配置 Anthropic API Key
2. 每日练习：随机10道离线题库题目，无需网络
3. 模块专项：按模块针对性练习
4. AI对话：联网状态下，AI智能辅导
5. 学习数据自动保存到浏览器本地存储

## 技术栈

- 纯前端 PWA（HTML/CSS/JS）
- Anthropic API（Claude 模型）
- Service Worker 离线缓存
- localStorage 数据持久化
