# Dr Bulja — triển khai 7 ngôn ngữ trên Astro / EmDash

**Bản kiểm kê và source cập nhật:** 2026-11-19. **Môi trường CMS:** `MCP-Drbulja-staging`. **Trạng thái:** CODE_READY_FOR_BUILD / CMS_BLOCKED / NOT_DEPLOYED. Đây là source chỉnh sửa trên ZIP người dùng cung cấp, không phải bản đã triển khai Cloudflare.

## 1. Cấu hình ngôn ngữ

| Ngôn ngữ | Locale | Ví dụ public prefix |
|---|---|---|
| English (gốc) | `en` | `/` (không có prefix) |
| Français | `fr` | `/fr/` |
| Deutsch | `de` | `/de/` |
| Español | `es` | `/es/` |
| 日本語 | `ja` | `/ja/` |
| 한국어 | `ko` | `/ko/` |
| 简体中文 | `zh-CN` | `/zh-CN/` |

`src/site/config/locale-registry.json` là nguồn sự thật dùng chung cho `astro.config.mjs`, loại locale TypeScript, Intl/RSS và các script kiểm thử. Astro SSR dùng một bộ route; không tạo 6 website độc lập. Tất cả content detail và taxonomy yêu cầu locale thực, không giả mạo bài dịch bằng việc dịch slug từ nguồn.

## 2. Preflight staging qua MCP (đọc dữ liệu trực tiếp)

| Collection | Published tiếng Anh | Đã có tiếng Pháp | Cần bản dịch cho 6 locale, nếu mở rộng 100% |
|---|---:|---:|---:|
| Pages | 11 | 0 | 66 |
| Posts | 105 | 0 | 630 |
| Products | 7 | 0 | 42 |
| Services | 11 | 0 | 66 |
| **Tổng** | **134** | **0** | **804** |

Trong staging chỉ có menu `primary`, `footer`, `footer_connect`, `footer_contact`, `footer_legal` của locale `en`. Taxonomy `category`, `tag`, `type`, `line` cũng đang ở `en`.

**Blocker quan trọng:** Đã gọi `content_create` qua MCP cho locale `fr`, liên kết `translationOf` tới bài khoa học gốc `rf-amplifiers`. Server từ chối chính xác `[VALIDATION_ERROR] Locale "fr" is not configured for this site`. Nghĩa là không thể ghi bản dịch đúng Translation Group qua MCP **trước khi staging chạy bản code đã cấu hình 7 locale**. Không có nội dung CMS nào được tạo hoặc xuất bản trong quá trình thử này.

## 3. Những phần đã sửa trong ZIP

- `astro.config.mjs`, `src/site/config/locale-registry.json`, `locale.ts`: khai báo 7 locale, URL prefix, Intl, RSS, direction và type contract.
- `src/site/config/messages.ts`, `ui-translations.ts`, `shell-copy.ts`: dictionary UI cố định cho 7 locale, thông báo lỗi, search, card, pagination, điều hướng, form liên hệ.
- `src/site/shell/ApprovedGlobalHeader.astro` và `ApprovedGlobalFooter.astro`: nhận `locale`, nhãn dịch, menu/footer CMS đúng locale; Language Switcher hiển thị 7 lựa chọn, chỉ cho click khi trang tương ứng đã Published. Nếu menu/bài dịch chưa có thì không âm thầm lấy EN.
- `src/site/config/locale-navigation.ts`, `url-policy.ts`: link detail dùng `Translation Group` và slug **thực** Published; Page landing `/about/`, `/researches/`... dùng `site_route` ổn định để không chuyển nhầm `/pages/{slug}`. URL tiếng Anh cũ được ưu tiên theo legacy policy khi đã có ánh xạ.
- `src/queries/page-presentation/page-presentation.ts`: hỗ trợ Page có slug bản dịch khác slug tiếng Anh qua `site_route`, query theo locale và xác minh lại entry detail.
- `src/layouts/Base.astro`, chi tiết pages/posts/products/services: `<html lang>`, `hreflang` của published sibling, `x-default` khi bản EN có thật; không canonical bản dịch về English legacy permalink; đường dẫn locale phù hợp.
- Các composition trang approved: nội bộ link điều hướng tĩnh đã đưa qua URL policy. `src/styles/drb-i18n.css` bổ sung giao diện Language Switcher và font fallback CJK.
- `scripts/verify-i18n-runtime.mjs`, `scripts/verify-shell-locale.mjs`, `scripts/verify-i18n-topology.mjs`: tránh mặc định cứng `vi,en,zh`. `scripts/verify-drbulja-i18n-source.mjs`: kiểm tra code 7 locale, dictionary và an toàn publish.
- `docs/i18n/rf-amplifiers-drafts.json`: sáu bản dịch **nháp offline** cho bài pilot, chưa nhập EmDash và chưa được kiểm duyệt khoa học. Dùng làm đầu vào xem xét **sau khi staging đã bật locale**; trước khi import phải kiểm tra văn phong ngành RF, công thức, tên riêng, figure reference và PortableText serialization. Đây không phải bằng chứng 6 bài đã dịch thành công trong CMS.

## 4. Các giới hạn còn lại / yêu cầu nghiệm thu

1. **Bắt buộc deploy lên staging trước** để EmDash cho phép tạo locale `fr`,`de`,`es`,`ja`,`ko`,`zh-CN`. Không tự xóa DB, không re-bootstrap, không đổi secret/Cloudflare binding. Kiểm tra backup D1 và source revision trước khi deploy.
2. Dịch đầy đủ nội dung Page Blocks và những đoạn copy còn hardcode trong approved composition. Hiện mới dịch bộ nhãn UI và header/footer; **chưa thể tuyên bố 7 ngôn ngữ nội dung hoạt động hoàn chỉnh**. Ưu tiên tạo các bản `pages/home`, `pages/about`, Page landing rồi bài pilot.
3. Qua MCP: tạo bản nháp với `translationOf` theo `Translation Group`; dịch đầy đủ content/rich text, nested blocks, SEO, alt, menu, taxonomy; giữ nguyên số liệu, bảng, công thức, figure/media, tác giả và tham chiếu khoa học. Kiểm QA, peer-review, SEO rồi mới xuất bản. Mỗi locale chọn menu đúng liên kết đã Published.
4. Đối chiếu `/`, `/fr/`, `/de/`, `/es/`, `/ja/`, `/ko/`, `/zh-CN/`; chi tiết Pages/Post/Product/Service, search, taxonomy, form, header/footer, nội dung dài/CJK, 404 và switcher chỉ tới sibling Published.
5. Kiểm thực tế canonical của mỗi locale, hreflang reciprocal, sitemap, robots và structured data. Hreflang hiện được bổ sung tại Base; cần thử khi kết nối EmDash SEO hook để tránh duplicate tag và kiểm tra legacy mapping thực tế.

## 5. Lệnh kiểm thử và trạng thái

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm verify:i18n:source
corepack pnpm typecheck
corepack pnpm build
corepack pnpm dev
# Sau khi kết nối Staging và có dịch Published:
corepack pnpm verify:i18n:runtime
corepack pnpm verify:i18n:shell
```

**Đã PASS:** `node scripts/verify-drbulja-i18n-source.mjs`; `node --check` các script `.mjs`; TypeScript transpile syntax scan cho các `*.ts` và frontmatter Astro. **NOT RUN**: `pnpm typecheck`, `pnpm build`, runtime smoke, cloud deployment, mobile screenshot, QA bản dịch trên MCP. Lý do: máy thực thi hiện không có package dependencies và Corepack không tải được `pnpm` do DNS `EAI_AGAIN registry.npmjs.org`.

## 6. Rollback

Source: trả về commit/source ZIP trước cập nhật; deploy lại revision trước trên Artifacts. Staging: không có CMS mutation thành công, nên không cần rollback bản ghi. Khi tạo draft sau này: phải ghi log `collection/sourceId/locale/translationId/status/revision`; không xóa/ghi đè bản dịch đang được editor xử lý. Production chỉ thực hiện sau khi đạt QA staging và được duyệt.
