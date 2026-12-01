# safe4-wallet-desktop 开发指南

本仓库负责桌面钱包、账户管理、本地签名和链上操作。钱包通过节点 RPC 广播交易并查询回执，通过 SafeScan API 查询历史、资产和市场数据。

## 技术栈与目录

- 使用 TypeScript/TSX、Electron 26、React 18、React Router 6、Ant Design 5、Redux Toolkit 1.9、Web3React、ethers 5、Web3.js 4 和 SQLite3 5.1。使用 Webpack 5 与 electron-builder 24 构建和打包。具体版本见 `package.json`、`release/app/package.json` 和锁文件。
- `src/main/` 管理窗口、IPC、签名、本地 SQLite 和节点运维相关 SSH 操作。`preload.ts` 和 `preload-dapp.ts` 分别提供钱包 IPC 桥和 DApp Provider。
- `src/renderer/` 包含转账、锁仓、节点、提案、Safe3、合约、资产发行、Swap、Farm 和 DApp 页面，以及网络连接、ABI、Redux 状态和 API 服务。`.erb/` 管理构建配置，`release/app/` 声明打包应用和原生依赖。

## 构建与开发

- CI 使用 Node 18。`npm install` 安装依赖并处理原生模块，`npm start` 启动开发环境，`npm run build` 编译主进程和渲染进程，`npm run package` 输出本平台安装包到 `release/build/`。
- 使用 `npm run lint` 和 `npm exec tsc -- --noEmit` 检查代码。Jest 测试位于 `src/__tests__/`，`npm test` 的初始化会检查主进程和渲染进程构建产物，缺失时先运行 `npm run build`。
- 遵循 TypeScript 严格模式、ERB ESLint 和 EditorConfig 的两空格缩进。保持渲染进程构造与广播交易、主进程签名的边界。改动 IPC 时核对 preload 桥、类型声明、主进程处理器和调用方。

## 跨仓库与 Git

- 开发前主动读取上一级的 [工作空间指令](../AGENTS.md) 和 [统一架构文档](../ARCHITECTURE.md)。跨项目开发必须核对提供方和调用方的实际代码。
- 修改公共 API、协议或跨项目数据结构前，先分析 SafeScan 请求与响应、节点 RPC、网络标识和浏览器跳转的兼容性。公共契约变更须经用户明确批准。
- 在本仓库内执行 Git 操作，保留已有改动。按任务范围修改，保留各仓库独立的 Git 历史。
