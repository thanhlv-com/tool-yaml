# YAML Dev Tool

Ứng dụng Vite + React + TypeScript để xử lý dữ liệu ngay trên trình duyệt: YAML format/validate, diff chi tiết, merge, YAMLPath query, Pipeline transform, Privacy masking, Tree Explorer + Path Inspector, YAML -> JSON/XML/Properties/TypeScript DTO/Java DTO, YAML/JSON <-> CSV, escape/unescape, và Patch (RFC 6902).

## Chạy local

Yêu cầu: Node.js 20+.

```bash
npm ci
npm run dev
```

Dev server mặc định: `http://0.0.0.0:3000`.

## Build và kiểm tra

```bash
npm run lint
npm run build
npm run preview
```

## Danh sách mode hiện có

- `/editor`: YAML editor (format, minify, validate).
- `/diff`: so sánh hai YAML bằng Monaco DiffEditor, có `Format` cho cả 2 pane và panel diff chi tiết theo path.
- `/merge`: merge hai cấu trúc YAML (`LEFT_YAML` + `RIGHT_YAML`) thành `MERGED_RESULT`.
- `/query`: chạy YAMLPath query trên input YAML.
- `/pipeline`: chạy chuỗi transform steps (`query`, `set`, `remove`, `pick`, `mask`, `convert`) trên YAML.
- `/privacy`: mask dữ liệu nhạy cảm theo `keys` và/hoặc `jsonPathPatterns`.
- `/tree`: khám phá cây YAML (expand/collapse) và inspect path/node theo JSON Pointer hoặc YAMLPath.
- `/convert`: convert từ YAML sang `JSON`, `XML`, `Properties`, `TypeScript DTO`, hoặc `Java DTO`.
- `/schema-generate`: tạo Schema từ sample YAML.
- `/schema-mock`: sinh mock data từ Schema (hỗ trợ `type`, `enum`, `const`, `format`, `oneOf/anyOf/allOf`, `$ref` local, `min/max`).
- `/schema-validate`: validate YAML data theo Schema (chọn draft + custom keywords).
- `/csv`: chuyển đổi YAML/JSON <-> CSV (delimiter/header/quote/escape options).
- `/escape`: escape/unescape chuỗi.
- `/patch`: generate/apply Patch operations.

Lưu ý route cũ `/yaml` vẫn được nhận để tương thích link cũ, sau đó tự canonical redirect về `/convert`.

## Khả năng hiện có nổi bật

- Type hints hiển thị trực tiếp bên trong editor (Monaco content widget) cho cả object/array/scalar, kèm path và thông tin số lượng (`items`, `keys`), có toggle `Type Hints`.
- Workspace History có thể bật/tắt theo mode, hỗ trợ `Undo`/`Redo`/`Save Snapshot` và restore snapshot theo dropdown.
- Diff report có summary (`+/-/~`) và danh sách detail theo từng operation/path để phân tích nhanh case thiếu item hoặc đổi kiểu dữ liệu.
- Merge report có summary số thay đổi (`ops`, `+keys`, `overwrite`, `+array`, `type-conflict`) để theo dõi kết quả hợp nhất.
- Persist state vào `localStorage` (`yaml-dev-tool.state.v1`): reload vẫn giữ input/output/options/theme, `Type Hints`, và mode cuối.
- `Sync Input` đồng bộ input giữa các mode editor (trừ `schema-mock` để giữ schema mẫu riêng).
- Hỗ trợ import input từ file qua nút `Open` theo từng mode.
- Hỗ trợ share link theo mode hiện tại qua nút `Share` trên tất cả action bar (link chứa state mode hiện tại trong query `?share=...`, mở link sẽ tự điều hướng về mode trong payload rồi load dữ liệu tương ứng).
- Shortcut chính: `Ctrl/Cmd + Enter` (run), `Ctrl/Cmd + Shift + F` (format), `Ctrl/Cmd + Shift + M` (minify).
- Hỗ trợ download output theo định dạng phù hợp (`.json`, `.yaml`, `.xml`, `.properties`, `.ts`, `.java`, `.csv`, `.tsv`, `.txt`, `patch-result.yaml`).
- Offline-first PWA: build tạo service worker + web manifest, cache local các asset chính để app vẫn mở và thao tác được trong điều kiện mạng chập chờn/mất mạng.
- Responsive layout cho mobile/tablet/desktop: mobile dùng mode dropdown, từ `sm` trở lên dùng tab navigation cuộn ngang; workspace tự đổi số cột theo kích thước màn hình và action bar tự wrap controls.

## Cấu trúc chính

- `src/router/AppRouter.tsx`: route entrypoint.
- `src/features/json-tool/JsonToolPage.tsx`: page điều phối action bar + workspace theo mode.
- `src/features/json-tool/components/action-bars/`: nhóm action bar theo mode.
- `src/features/json-tool/components/workspaces/`: nhóm workspace editor theo mode.
- `src/features/json-tool/components/navigation/`: top navigation.
- `src/features/json-tool/modeRoutes.ts`: map mode <-> route.
- `src/features/json-tool/seo.ts`: route-level SEO metadata + structured data updater.
- `src/features/json-tool/useJsonToolState.ts`: state trung tâm + xử lý mode + localStorage persistence.
- `src/features/json-tool/utils.ts`: helper cho schema/csv/escape/patch.
- `public/robots.txt`, `public/sitemap.xml`, `public/llms.txt`: static SEO/AI crawler hints.

## Tài liệu chi tiết

- [Current Features](docs/FEATURES.md)
- [Feature Roadmap](docs/ROADMAP.md)
