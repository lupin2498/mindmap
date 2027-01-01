# Sổ tay kiểm thử: mindmap
<!-- Agent test-fix-bug tự cập nhật sau mỗi lần chạy. -->
Phạm vi đã kiểm tới nay: bản web trong `web/`. App Windows (`src/`, `installer/`, `tests/` ở gốc) chưa kiểm, chỉ đọc để đối chiếu.

## Lệnh và môi trường
Chạy trong `web/`:
- kiểm kiểu `npm run -s check`; định dạng `npx prettier --check .` (CI không chạy bước này); đơn vị `npm run test:unit`
- giao diện: `npm run -s build` rồi `npx playwright test --project=chrome --project=android --workers=2 --trace off` (128 bài, khoảng 1 phút)
- Test giao diện phục vụ `dist/`: đổi mã trong `app/` mà không build lại thì test chạy mã cũ.
- Đối số trần của `playwright test` lọc theo tên FILE, lọc theo tên bài dùng `-g`.
- Firefox, WebKit, Edge chỉ chạy ở CI (`.github/workflows/web.yml`); `touch.spec.js` và `fingers-touch.spec.js` chỉ chạy ở dự án `android`, `iphone`.
- Fuzz lõi dài hơn: `SEEDS=1500 STEPS=300 node --test tests/unit/random-edits.test.js`.
- So với bản cũ: `git archive <sha> web` ra thư mục khác, chép `tests/` mới vào, đổi cổng trong `playwright.config.js` và build; cách này cho biết test mới có đỏ trên mã cũ không.

## Bẫy của dự án
- [2027-01-01] `store.#run` tự thử lại một lần → giả lỗi lưu phải hỏng đủ số lần, hỏng một lần thì test xanh giả (bằng chứng: b2255b2)
- [2027-01-01] Gửi sự kiện chạm giả bằng JS thì trình duyệt không cuộn và không cảnh báo → muốn thấy lỗi `preventDefault` phải dùng CDP `Input.dispatchTouchEvent` (0c12560)
- [2027-01-01] `dblclick()` không có khoảng nghỉ thì nhanh hơn người → dùng `{ delay: 50 }` rồi chờ quá 1 giây mới đếm (29fc5bc, f91a1a7)
- [2027-01-01] Canvas vẽ sau khi mở sơ đồ → hàm trợ giúp phải chờ chủ đề có chỗ trước khi bấm (e6f9cbc); định vị hộp thoại bằng `dialog[open]` vì hộp vừa đóng còn trong trang (e7ea564)
- [2027-01-01] Muốn dựng "máy bận" → `app.holdStore()` giữ kho, `app.delayNextSaved()` báo lưu xong muộn 600 ms; đừng dựa vào máy chậm thật (b94298e)
- [2027-01-01] Script bấm `.click()` vẫn trúng nút ở trang đã ẩn, người dùng thì không → người dùng ngẫu nhiên phải giới hạn trong trang đang hiện, nếu không sẽ báo lỗi giả (hạt 193)
- [2027-01-01] Nút xác nhận mất dữ liệu không nhận chuột hay chạm trong 0,5 giây đầu (có chủ đích, f91a1a7) → test phải chờ nút nhận được rồi mới bấm
- [2027-01-01] Hai cửa sổ cùng sửa một sơ đồ: bản lưu sau thắng, cửa sổ kia nhận thành một bước hoàn tác. Đây là thiết kế, không phải lỗi.

## Bản đồ phủ
- Lưu trữ, nhiều cửa sổ, đầy bộ nhớ, đóng cửa sổ ngay sau khi sửa: `storage`, `navigation`; còn thiếu: tiến trình trình duyệt bị giết hẳn, iPhone thật ngắt kết nối khi ở nền
- Chuyển trang, nút quay lại, mở thẳng bằng địa chỉ: `navigation`
- Hộp thoại, Enter giữ, bấm đúp, bộ gõ: `dialogs`; bộ gõ chỉ mô phỏng
- Chuột, bàn phím, chạm nhiều ngón: `pointer`, `fingers-touch`, `touch`, `editor`
- Nạp file: `load`, `load-busy`, `load-deep`; hộp chọn thư mục thật và "Mở bằng" kiểm tay
- Vẽ sơ đồ: `drawing`, `editor`
- Xuất PNG: `picture`; giới hạn cạnh ảnh 32767 px cần xác nhận ở Firefox, Safari
- Danh sách, màn hẹp, xoay ngang, lời mời cài: `list`, `small`; chỗ còn yếu: chữ hệ thống phóng rất to
- Lõi (sửa, hoàn tác, bố cục, JSON): test đơn vị và `random-edits` (30 hạt × 120 bước trong CI)
- Ngoại tuyến, cập nhật phiên bản: `offline`
- Trợ năng: kiểm bằng script một lần, chưa có test giữ; màn hình đọc thật chưa thử

## Việc còn treo
- [ ] Xem kết quả CI ở Firefox, WebKit, Edge cho các bài mới, nhất là `storage` (tin gửi trong `pagehide`), `picture` (ảnh lớn), `dialogs` (bộ gõ)
- [ ] Đường nối dài hàng chục nghìn đơn vị vẽ chậm (200 đường như vậy trên 5000 chủ đề: khoảng 145 ms mỗi khung)
- [ ] Sơ đồ đã lưu mà không đọc được thì biến mất khỏi danh sách và bản sao lưu, chỉ có dòng cảnh báo trong console; bản Windows cũng vậy
- [ ] Mỗi lần lưu lỗi mở thêm một kết nối IndexedDB mà không đóng cái cũ
- [ ] Trạng thái thu gọn của nhánh không được đọc ra cho trình đọc màn hình; menu không có tên
- [ ] Bản Windows (`Editor/TopicNavigator.cs`) còn lỗi ↑/↓ kẹt giữa hai chủ đề cùng độ cao, đã sửa ở web (2fff3da)
- [ ] Đưa người dùng ngẫu nhiên (một và hai cửa sổ) vào repo thành một lệnh riêng nếu muốn chạy định kỳ; hiện chỉ là script tạm

## Ghi nhanh

## Nhật ký
- 2027-01-01 | nhánh claude/charming-brown-6b6vxv (gộp từ worktree) | sha b94298e | chế độ toàn diện, lần đầu | phạm vi web/ | đơn vị 74/74, giao diện 128/128 (chrome, android) | sửa 31 lỗi (4 nghiêm trọng, 6 cao) | Firefox, WebKit, Edge chờ CI | khoảng 4 giờ 10 phút
