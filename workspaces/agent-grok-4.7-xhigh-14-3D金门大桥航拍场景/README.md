# 金门大桥 · 海湾航拍

独立单文件 Three.js 场景：程序化金门大桥、海湾水面、车流与电影航拍。

## 打开方式

ES Module 需要通过本地 HTTP 服务访问，不要直接用 `file://` 打开。

```bash
npm install
npm run serve
```

浏览器访问 `http://127.0.0.1:4173`。

## 操作

- 拖拽 / 滚轮：OrbitControls 观察
- 右上角 HUD：切换金色日落、晨雾白昼、璀璨夜景
- 电影自动航拍巡游：沿平滑曲线低空掠过桥塔与海面
- 滑杆：海雾浓度、车流密度

## 测试

```bash
npm test
```
