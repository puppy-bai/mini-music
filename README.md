# MiniMax Private Music

一个基于 Next.js 与 MiniMax 音乐生成 API 的私人 AI 音乐创作播放器：从灵感、歌词、歌曲生成，到本地音乐库、歌单管理和底部迷你播放器，集中在一个轻量网页应用里完成。

> 适合音乐创作者、短视频运营、播客/游戏/品牌内容团队，以及想要快速把灵感变成可试听音频的个人用户。

## 项目亮点

- **AI 歌曲生成**：输入风格、情绪、速度、乐器、歌词等描述，调用 MiniMax `music-2.6` 生成可试听音频。
- **歌词助手**：通过 `lyrics_generation` 先生成歌词，再一键填入歌曲创作区，减少从空白页开始的阻力。
- **私人音乐库**：生成结果可保存到音乐库，也支持导入本地音频，统一管理 AI 作品和已有素材。
- **歌单管理**：支持创建歌单、加入歌曲、重命名、删除、收藏、下载，适合整理不同项目或风格素材。
- **全局迷你播放器**：底部常驻播放器支持播放/暂停、上一首/下一首、进度拖动、列表循环、单曲循环和随机播放。
- **本地与云端兼容**：本地开发时音频落盘到 `public/generated` / `public/library`；部署到 Vercel 时可接入 Vercel Blob 做持久化存储。
- **产品化界面**：玻璃拟态卡片、暗色/亮色主题切换、专辑网格和响应式布局，开箱即可作为产品 Demo 展示。

## 解决什么痛点

传统 AI 音乐工具通常把“生成”和“管理”割裂开：生成后需要手动下载、改名、分类、再用另一个播放器试听。MiniMax Private Music 把这些步骤串成一条流畅链路：

1. 在同一个页面填写灵感并生成歌词/歌曲。
2. 先试听，满意后再保存，避免无效素材堆积。
3. 自动进入私人音乐库，可按歌单归档。
4. 通过全局播放器连续试听和筛选。
5. 需要交付时再下载到本地。

它更像一个“私人 AI 音乐工作台”，而不是单次生成脚本。

## 功能概览

| 模块 | 路径 | 说明 |
| --- | --- | --- |
| AI 创作台 | `/create` | 配置 MiniMax API、生成歌词、生成歌曲、试听并保存 |
| 音乐播放器 | `/player` | 音乐库、歌单、收藏、导入、下载、播放队列 |
| 全局播放器 | 全站底部 | 常驻播放控制、播放模式切换、进度控制 |
| API 路由 | `/api/*` | 音乐生成、歌词生成、音频保存、本地导入 |

## 技术栈

- **框架**：Next.js App Router
- **语言**：TypeScript
- **UI**：React 19、Tailwind CSS 4
- **AI 能力**：MiniMax Music / Lyrics API
- **存储**：浏览器 localStorage、本地文件系统、可选 Vercel Blob
- **部署**：Vercel

## 快速开始

### 1. 克隆项目

```bash
git clone <your-repo-url>
cd <your-repo-name>
```

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

复制示例文件：

```bash
cp .env.example .env.local
```

填写 MiniMax API Key：

```bash
MINIMAX_API_KEY=你的_MiniMax_API_Key
MINIMAX_BASE_URL=https://api.minimaxi.com
```

如果部署到 Vercel 并希望线上持久保存音频，再补充：

```bash
BLOB_READ_WRITE_TOKEN=你的_Vercel_Blob_Token
```

### 4. 启动开发服务

```bash
npm run dev
```

打开浏览器访问：

```text
http://localhost:3000
```

首页会自动跳转到 `/create`。

## 使用方法

### AI 创作歌曲

1. 打开 `/create`。
2. 填入 MiniMax API Key、Base URL、模型名和接口路径（默认已预填常用值）。
3. 输入歌曲标题、风格描述和可选歌词。
4. 选择“自动生成歌词”或“纯音乐”。
5. 点击“生成试听”。
6. 试听满意后，保存到音乐库或下载到本地。

### 生成歌词

1. 在“歌词助手”里输入主题，例如“写一段适合未来感流行曲风的副歌歌词”。
2. 设置语言，如 `zh` 或 `en`。
3. 点击“生成歌词并填入歌曲”。
4. 歌词会自动进入歌曲创作区。

### 管理音乐库

1. 打开 `/player`。
2. 创建歌单并切换不同歌单视图。
3. 导入本地音频或播放 AI 生成歌曲。
4. 对歌曲执行收藏、重命名、加入歌单、下载、删除等操作。
5. 使用底部播放器进行连续试听。

## 环境变量

| 变量名 | 必填 | 说明 |
| --- | --- | --- |
| `MINIMAX_API_KEY` | 是 | MiniMax API Key；也可在页面里临时填写 |
| `MINIMAX_BASE_URL` | 否 | MiniMax API 地址，默认 `https://api.minimaxi.com` |
| `BLOB_READ_WRITE_TOKEN` | 否 | Vercel Blob 读写 Token；线上持久保存音频时使用 |

## API 路由

| 路由 | 方法 | 作用 |
| --- | --- | --- |
| `/api/music/generate` | `POST` | 提交音乐生成任务并轮询结果 |
| `/api/lyrics/generate` | `POST` | 生成歌词 |
| `/api/assets/save` | `POST` | 保存远程生成的音频 |
| `/api/library/import` | `POST` | 导入本地音频文件 |

## 项目结构

```text
.
├── src
│   ├── app
│   │   ├── api                 # Next.js API 路由
│   │   ├── create              # AI 创作台
│   │   └── player              # 音乐播放器
│   ├── components              # 顶部导航、全局迷你播放器
│   └── lib
│       ├── client              # 客户端音乐状态与持久化
│       ├── minimax             # MiniMax API 客户端
│       └── server              # 服务端音频保存逻辑
├── public
│   ├── generated               # AI 生成音频（本地运行生成）
│   └── library                 # 导入的本地音乐（本地运行生成）
├── scripts                     # Windows 启动器脚本
└── package.json
```

## 部署到 Vercel

1. 将项目上传到 GitHub。
2. 在 Vercel 导入该仓库。
3. Framework Preset 选择 `Next.js`。
4. 配置环境变量：
   - `MINIMAX_API_KEY`
   - `MINIMAX_BASE_URL`
   - `BLOB_READ_WRITE_TOKEN`（需要线上保存音频时）
5. 部署完成后访问 Vercel 分配的域名。

> 如果不配置 `BLOB_READ_WRITE_TOKEN`，本地运行仍可保存到 `public/generated` / `public/library`；但 Vercel 的 Serverless 文件系统不适合做长期音频存储。

## GitHub 发布建议

上传前建议确认：

- 不提交 `.env.local`、`.env` 等密钥文件。
- 不提交个人生成音频、导入音乐、`.next`、`node_modules`、桌面启动器构建产物。
- 如需展示效果，可在 README 里补充截图或 Demo 链接。
- 如果公开仓库，请确认示例音频、图片和品牌名称没有版权风险。

## 常用命令

```bash
npm run dev      # 启动开发服务
npm run build    # 构建生产版本
npm run start    # 启动生产服务
npm run lint     # 代码检查
```

## 适合的使用场景

- 短视频 BGM 快速打样
- 品牌/产品宣传音乐灵感探索
- 游戏、播客、直播素材管理
- AI 音乐生成能力 Demo
- 私人音乐素材库与试听工作台

## License

当前项目尚未指定开源协议。发布到 GitHub 前，如果希望他人可自由使用、修改和分发，建议补充 MIT License；如果暂时只做展示，可先保持未授权状态。
