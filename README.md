# MindFlow

Ứng dụng vẽ sơ đồ tư duy, làm theo MindFlow trên Android: cùng cách sắp xếp, cùng màu sắc, cùng thao tác và cùng định
dạng file. Có hai bản:

| | Chạy trên | Cách mở |
| --- | --- | --- |
| [Bản web](#bản-web) | Điện thoại và máy tính, trong trình duyệt hoặc cài như ứng dụng (PWA) | <https://lupin2498.github.io/mindmap/> |
| [Bản Windows](#bản-windows) | Windows 10 và Windows 11 | `MindFlow-Setup.exe` hoặc `MindFlow.exe` |

Cả hai bản đều dùng được khi không có mạng, có tiếng Việt và tiếng Anh, tự lưu sau mỗi thay đổi, hoàn tác được, và theo
chế độ sáng hoặc tối của máy.

![MindFlow trên máy tính](web/app/screenshots/computer.png)

## Cách dùng

| Việc | Phím | Chuột |
| --- | --- | --- |
| Thêm chủ đề con | Tab | Nút ở thanh dưới |
| Thêm chủ đề ngang cấp | Enter | Nút ở thanh dưới |
| Sửa chủ đề hoặc ghi chú đường nối | F2 | Nhấp đúp |
| Xóa | Delete | Nút ở thanh dưới |
| Thu gọn, mở rộng nhánh | Phím cách | Bấm số ở cạnh nhánh để mở lại |
| Chọn chủ đề bên cạnh | Phím mũi tên | Bấm vào chủ đề |
| Dời chủ đề | | Kéo |
| Chuyển sang nhánh khác | | Kéo rồi thả lên chủ đề đích |
| Nối hai chủ đề | Ctrl+L | Bấm chủ đề đích, Esc để hủy |
| Hoàn tác, làm lại | Ctrl+Z, Ctrl+Y | Nút ở thanh trên |
| Phóng to, thu nhỏ | Ctrl++, Ctrl+- | Ctrl và con lăn |
| Vừa màn hình | Ctrl+0 | Nút ở thanh trên |
| Di chuyển sơ đồ | | Kéo nền, hoặc con lăn |
| Xuất ảnh PNG | Ctrl+E | Nút ở thanh trên |
| Về danh sách | Alt+← | Nút mũi tên ở góc trái |

Trong danh sách: Ctrl+N tạo sơ đồ (trên web chỉ có khi đã cài ứng dụng), F2 đổi tên, Delete xóa. Nhấp chuột phải ở đâu
cũng có menu. Bản web còn có Ctrl+O để nạp sơ đồ từ máy. Trên máy Mac, dùng ⌘ thay cho Ctrl.

Trên màn hình cảm ứng: chạm để chọn, chạm hai lần để sửa, chụm hai ngón để phóng to hoặc thu nhỏ. Riêng bản web, kéo một
ngón luôn là di chuyển sơ đồ; muốn dời chủ đề thì giữ một lúc rồi kéo, còn giữ rồi thả ra là mở menu.

## Bản web

### Cài vào máy

Mở <https://lupin2498.github.io/mindmap/> rồi:

| Máy | Cách cài |
| --- | --- |
| Windows, Linux, Mac | Dùng Edge hoặc Chrome, bấm **Cài ứng dụng** ngay trên trang hoặc **Cài đặt** ở cuối thanh địa chỉ. Trên Mac có thể dùng Safari: Tệp, **Thêm vào Dock**. |
| Android | Dùng Chrome, bấm **Cài ứng dụng** ngay trên trang, hoặc ⋮ của Chrome rồi **Thêm vào màn hình chính**. |
| iPhone, iPad | Dùng Safari, bấm Chia sẻ rồi **Thêm vào MH chính**. Nên làm trước khi vẽ: ứng dụng đã cài không thấy sơ đồ vẽ trong Safari. |

Cài theo cách này không phải tải file `.exe` nên không gặp cảnh báo của Windows. Khi có bản mới, trang danh sách hiện
nút **Cập nhật**.

### Dữ liệu trên web

Sơ đồ nằm trong trình duyệt của từng máy, không gửi đi đâu và cũng không tự đồng bộ. Xóa dữ liệu của trang trong trình
duyệt là mất sơ đồ, nên thỉnh thoảng hãy bấm ⋮, **Sao lưu tất cả sơ đồ**.

Để đưa các sơ đồ đã có trong máy vào, bấm **Nạp sơ đồ từ máy** ở trang danh sách, rồi chọn file hoặc cả thư mục. Có ba
cách khác: kéo thả file hay thư mục vào trang, bấm Ctrl+O, hoặc mở file `.json` bằng ứng dụng MindFlow đã cài (Chrome và
Edge trên máy tính). Nạp được file lưu từ bản web, file sao lưu và sơ đồ của bản Windows. Sơ đồ đã có mà khác với bản
trong file thì app hỏi muốn giữ cả hai hay thay thế.

- **Sang máy khác:** gửi file sao lưu sang máy đó, rồi nạp file ấy.
- **Từ bản Windows sang web:** bấm **Nạp sơ đồ từ máy**, **Chọn thư mục**, dán `%APPDATA%\MindFlow\maps`, bấm Enter hai
  lần rồi đồng ý tải lên. Cửa sổ chọn thư mục không hiện file nên thư mục trông như trống, còn "tải lên" ở đây chỉ là
  đọc trên máy.
- **Từ bản Android:** không được, vì bản đó chỉ xuất ảnh PNG, không xuất file sơ đồ.
- **Từ web sang bản Windows:** bấm ⋮ cạnh sơ đồ, **Lưu thành file**, rồi chép file vào thư mục trên với tên là giá trị
  `id` ở đầu file, ví dụ `74491a38-00f7-48d8-bf6f-34b50d35a9aa.json`.

## Bản Windows

Chạy trên Windows 10 (phiên bản 1803 trở lên) và Windows 11, không phải cài thêm gì.

| File | Dùng khi |
| --- | --- |
| `MindFlow-Setup.exe` | Muốn cài vào máy. Không cần quyền quản trị; có biểu tượng trên màn hình nền và trong menu Start. |
| `MindFlow.exe` | Muốn chạy ngay, không cài. Chép file này đi đâu cũng chạy được. |

Lên bản mới thì mở `MindFlow-Setup.exe` của bản mới và cài đè, không cần gỡ bản cũ. Sơ đồ và cài đặt vẫn giữ nguyên.

### Nếu Windows không cho mở

Hai file chưa có chữ ký số nên Windows chặn chúng ở lần mở đầu tiên sau khi tải về.

- **Hộp thoại "Windows đã bảo vệ PC của bạn"** (Windows protected your PC) chỉ có nút Không chạy (Don't run): bấm dòng chữ
  **Thông tin thêm** (More info), rồi bấm nút **Vẫn chạy** (Run anyway) vừa hiện ra.
- **Không có dòng Thông tin thêm, hoặc có nhắc tới Smart App Control:** tính năng này của Windows 11 chặn mọi ứng dụng lạ
  chưa ký số và không cho mở riêng từng file. Chỉ chạy được nếu tắt nó trong Windows Security, mục App & browser control.
  Tắt đi thì máy kém được bảo vệ hơn, và trên một số bản Windows phải cài lại máy mới bật lại được.

### Dữ liệu trên Windows

| Nội dung | Nơi lưu |
| --- | --- |
| Sơ đồ, mỗi sơ đồ một file | `%APPDATA%\MindFlow\maps` |
| Ảnh đã xuất | `Pictures\MindFlow` |

Gỡ ứng dụng không xóa các file này. File sơ đồ có cùng định dạng với bản Android (thư mục `files/maps` của ứng dụng),
nên chép sang là mở được.

## Dựng từ mã nguồn

### Web

Cần [Node.js 22](https://nodejs.org). Mã nằm trong thư mục `web`, là JavaScript thuần, không dùng thư viện nào.

```bash
cd web
npm ci
npx playwright install chromium
npm test
npm start
```

`npm start` mở trang tại <http://localhost:8080/mindmap/>. GitHub Actions thử trang trên Chrome, Edge, Firefox và nhân
của Safari sau mỗi lần đẩy mã, rồi đưa nhánh `main` lên GitHub Pages. Phải bật GitHub Pages một lần: vào Settings, Pages,
chọn Source là **GitHub Actions**.

### Windows

Cần [.NET SDK 10](https://dotnet.microsoft.com/download) và [NSIS 3](https://nsis.sourceforge.io) cho bộ cài. Dựng được
cả trên Linux.

```bash
dotnet test tests/MindFlow.Tests
dotnet build src/MindFlow -c Release
makensis installer/MindFlow.nsi
```

Kết quả là `src/MindFlow/bin/Release/net472/MindFlow.exe` và `dist/MindFlow-Setup.exe`; tạo thư mục `dist` trước nếu
chưa có.

`tests/MindFlow.UiTests` điều khiển ứng dụng thật bằng chuột, bàn phím và cảm ứng, nên chỉ chạy trên Windows. GitHub
Actions chạy tất cả sau mỗi lần đẩy mã và giữ lại hai file cài đặt cùng ảnh chụp màn hình.
