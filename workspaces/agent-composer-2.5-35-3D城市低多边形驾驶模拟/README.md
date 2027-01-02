# PolyDrive City

低多边形开放城市驾驶模拟（Three.js + 单页 `index.html` 入口）。

## 运行

```bash
npm install
npm run serve
```

浏览器打开终端提示的地址（默认 `http://localhost:5199`）。需联网加载 Three.js CDN。

## 操作

| 键 | 功能 |
|----|------|
| W / S | 加速 / 刹车倒车 |
| A / D | 转向 |
| Space | 手刹漂移 |
| N | 晴日 ↔ 赛博夜景 |
| C | 近景 / 远景 / 俯视 |

## 测试

```bash
npm test
```

按阶段过滤：`npx playwright test -g "阶段 3"`