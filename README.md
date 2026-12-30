# MindFlow cho Windows

Ứng dụng vẽ sơ đồ tư duy cho Windows 10 và Windows 11, làm theo MindFlow trên Android: cùng cách sắp xếp, cùng màu
sắc, cùng thao tác và cùng định dạng file.

- Chạy trên Windows 10 (phiên bản 1803 trở lên) và Windows 11, không cần mạng và không phải cài thêm gì.
- Có tiếng Việt và tiếng Anh, đổi bằng nút ở góc trên bên phải.
- Tự lưu sau mỗi thay đổi, hoàn tác và làm lại được.
- Theo chế độ sáng hoặc tối của Windows.

## Cài đặt

| File | Dùng khi |
| --- | --- |
| `MindFlow-Setup.exe` | Muốn cài vào máy. Không cần quyền quản trị; có biểu tượng trên màn hình nền và trong menu Start. |
| `MindFlow.exe` | Muốn chạy ngay, không cài. Chép file này đi đâu cũng chạy được. |

### Nếu Windows không cho mở

Hai file chưa có chữ ký số nên Windows chặn chúng ở lần mở đầu tiên sau khi tải về.

- **Hộp thoại "Windows đã bảo vệ PC của bạn"** (Windows protected your PC) chỉ có nút Không chạy (Don't run): bấm dòng chữ
  **Thông tin thêm** (More info), rồi bấm nút **Vẫn chạy** (Run anyway) vừa hiện ra.
- **Không có dòng Thông tin thêm, hoặc có nhắc tới Smart App Control:** tính năng này của Windows 11 chặn mọi ứng dụng lạ
  chưa ký số và không cho mở riêng từng file. Chỉ chạy được nếu tắt nó trong Windows Security, mục App & browser control.
  Tắt đi thì máy kém được bảo vệ hơn, và trên một số bản Windows phải cài lại máy mới bật lại được.

## Cách dùng

| Việc | Phím | Chuột hoặc cảm ứng |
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
| Phóng to, thu nhỏ | Ctrl++, Ctrl+- | Ctrl và con lăn, hoặc chụm hai ngón |
| Vừa màn hình | Ctrl+0 | Nút ở thanh trên |
| Di chuyển sơ đồ | | Kéo nền, hoặc con lăn |
| Xuất ảnh PNG | Ctrl+E | Nút ở thanh trên |
| Về danh sách | Alt+← | Nút mũi tên ở góc trái |

Trong danh sách: Ctrl+N tạo sơ đồ, F2 đổi tên, Delete xóa. Nhấp chuột phải ở đâu cũng có menu.

## Dữ liệu

| Nội dung | Nơi lưu |
| --- | --- |
| Sơ đồ, mỗi sơ đồ một file | `%APPDATA%\MindFlow\maps` |
| Ảnh đã xuất | `Pictures\MindFlow` |

Gỡ ứng dụng không xóa các file này. File sơ đồ có cùng định dạng với bản Android (thư mục `files/maps` của ứng dụng),
nên chép sang là mở được.

## Dựng từ mã nguồn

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
