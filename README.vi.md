# Volo AI

[English](README.md)

Volo AI là ứng dụng chuyển văn bản thành giọng nói chạy trực tiếp trên máy
tính, sử dụng các mô hình OmniVoice và VieNeu.

## Cài ứng dụng

Volo AI chạy trên macOS (Apple Silicon), Windows x64 và Linux x64. macOS Intel
hiện không nằm trong danh sách nền tảng phát hành chính thức. Bản Linux dùng CPU
mặc định; máy có GPU NVIDIA tương thích có thể tải gói tùy chọn trong
**Settings**. Xem thêm tại [voloai.n2q.site](https://voloai.n2q.site/).

macOS (Apple Silicon) và Linux (x86_64):

```sh
curl -fsSL https://github.com/az-forge/volo-ai/releases/latest/download/install.sh | sh
```

Windows (x86_64), trong PowerShell:

```powershell
irm https://github.com/az-forge/volo-ai/releases/latest/download/install.ps1 | iex
```

Script tải bản phát hành mới nhất, kiểm tra SHA-256 (và chữ ký ứng dụng trên
macOS) rồi cài mà không hiện cảnh báo Gatekeeper: `Volo AI.app` trong
`~/Applications` trên macOS, AppImage cùng lệnh `volo-ai` và mục ứng dụng trên
Linux, và bộ cài theo người dùng trên Windows. Chạy lại cùng lệnh để cập nhật.
Đây là cách cài được hỗ trợ: tải tay ứng dụng macOS sẽ bị Gatekeeper chặn vì
bản build chưa được Apple công chứng (notarize).

## Bắt đầu sử dụng

1. Cài ứng dụng bằng lệnh ở trên.
2. Mở Volo AI, chọn OmniVoice hoặc VieNeu và làm theo hướng dẫn để tải mô hình.
3. Nhập nội dung, chọn giọng đọc rồi tạo âm thanh.
4. Nghe thử và lưu kết quả dưới dạng WAV hoặc MP3.

Sau khi tải các tệp mô hình cần thiết, việc tạo giọng nói chạy trên máy và có
thể dùng ngoại tuyến.

## Tính năng

- Tạo giọng nói tiếng Việt hoặc tiếng Anh.
- Dùng giọng tự động hoặc tạo giọng từ tệp âm thanh có sẵn.
- Lưu và dùng lại hồ sơ giọng nói trên máy.
- Giao diện ứng dụng bằng tiếng Việt hoặc tiếng Anh; đổi ngôn ngữ trong
  **Settings**.
- Xem trước và xuất âm thanh WAV hoặc MP3.

## Quyền riêng tư

Văn bản, tệp giọng nói, mô hình và âm thanh tạo ra được lưu trên thiết bị của
bạn. Ứng dụng cần Internet để tải bộ cài và các tệp mô hình; sau khi thiết lập,
việc tổng hợp giọng nói chạy cục bộ.

## Tài liệu khác

README [tiếng Anh](README.md) có hướng dẫn cài MCP server, dùng CLI và chạy ứng
dụng từ mã nguồn. Xem [trang tải Volo AI](https://voloai.n2q.site/) để biết
thông tin bộ cài mới nhất và hướng dẫn cho macOS.

Mã nguồn dự án: [github.com/az-forge/volo-ai](https://github.com/az-forge/volo-ai).
