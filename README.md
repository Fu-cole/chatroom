# Chatroom — 在线多人聊天室

基于 Firebase Realtime Database 的实时聊天室，纯静态前端，可托管于 GitHub Pages。

## 功能

- 实时多人聊天，消息即时送达
- 昵称系统，每人分配独立颜色标识
- 在线用户列表，加入/离开实时更新
- 输入状态提示（"xxx 正在输入…"）
- 最近 100 条消息历史自动同步
- 移动端响应式适配

## 快速开始

### 1. 创建 Firebase 项目

打开 [Firebase Console](https://console.firebase.google.com) → 添加项目 → 构建 → Realtime Database → 创建数据库（先选测试模式）。

### 2. 配置 firebaseConfig

项目概览 → 添加 Web 应用 → 复制 `firebaseConfig` 对象，粘贴到 `docs/client.js` 第 13 行替换占位配置。

### 3. 本地运行

```bash
npx serve public
```

浏览器打开 http://localhost:3000，输入昵称即可聊天。打开多个窗口模拟多人。

### 4. 部署安全规则

将 `database.rules.json` 的内容粘贴到 Firebase Console → Realtime Database → 规则 → 发布。

### 5. 部署到 GitHub Pages

把项目推送到 GitHub，仓库 Settings → Pages → Source 选 `/public` 目录即可。

## 文件结构

```
├── docs/
│   ├── index.html     # 聊天室页面
│   ├── style.css      # 样式
│   └── client.js      # Firebase 实时聊天逻辑
├── database.rules.json   # Firebase 安全规则
├── firebase.json         # Firebase Hosting 配置
└── .gitignore
```

## 技术栈

- Firebase Realtime Database — 实时消息同步
- 原生 HTML / CSS / JavaScript — 无框架，零构建步骤
- GitHub Pages — 静态托管
