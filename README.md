# 象山公交通勤助手

可配置起点和终点的象山公交实时查询助手，iPhone 15 竖屏适配。首次选择通勤站点后使用本地配置，无需登录或后端。默认根据北京时间切换上班/下班，支持手动切换。实时数据由官网提供，离线时只缓存页面，不缓存实时公交状态。

## GitHub Pages
1. 在 GitHub 新建公开仓库 BusCommute。
2. 上传本目录的所有文件到 main 分支根目录（包括 .nojekyll）。
3. Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: main / (root) → Save。
4. 等待 Pages 发布完成，使用实际 Pages URL 访问。
5. 在 iPhone 的 Safari 打开网页，分享 → 添加到主屏幕。

说明：官网直达链接已验证可自动选择候车站。实时数据须联网。
GitHub Pages V1.0


## V1.3（2026-12-13）
- `routes.json`：130路、G222路双向完整线路数据库，共160条站序记录，临时不停靠站不参与匹配。
- `route-core.js`：方向和站序匹配、查询链接生成、LocalStorage 配置校验与持久化。
- `app.js`：首次配置、站名筛选、往返匹配、设置修改、稳定直达模式。
- `sw.js`：离线缓存网页、脚本和站点库，实时数据始终由官网联网获取。
- 存储键：`buscommute.config.v1`，配置只保存于当前浏览环境，更新网页不会覆盖。
- 线路数据依据 2026-12-13 在掌上公交线路页面核验的完整站序；线路调整后需更新 JSON 数据库。仅支持该库内直达，不进行换乘规划。

### 回归测试
```sh
node tests/route-core.test.js
node tests/ui-state.test.js
```
逻辑测试 16/16（含全部 6,400 种有效站名组合）；UI 状态使用模拟 DOM 验证，非 iPhone 真机测试。


## V1.4（2026-12-13）
- 移除所有第三方内嵌窗口与实验模式，保留稳定直达查询。
- 实时查询使用普通同窗口链接，避免主动创建新窗口。外站的加载及 iOS 打开行为仍由官网和系统控制。
- LocalStorage 配置及线路库保持不变。
