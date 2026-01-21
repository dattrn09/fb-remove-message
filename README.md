# FB Message Cleaner (UI Automation Only)

Tiện ích mở rộng MV3 dành cho Chrome/Edge giúp bạn **quét và xóa tin nhắn Facebook** bằng cách tự động hóa thao tác UI như người dùng bấm chuột. Extension **không lấy cookie/token**, **không gọi API nội bộ**, **không vượt CAPTCHA**, và **luôn yêu cầu xác nhận** trước khi xóa hàng loạt.

## Kiến trúc ngắn gọn

- **content.js**: Content script thao tác DOM, quét message, mở menu, chọn Remove/Delete, xác nhận modal. Có state machine IDLE → SCANNED → RUNNING → PAUSED/STOPPED → DONE/ERROR.
- **ui.css**: CSS cho floating panel.
- **manifest.json**: MV3 với quyền tối thiểu, chỉ Facebook.

## Cấu trúc thư mục

```
.
├── manifest.json
├── content.js
├── ui.css
└── README.md
```

## Cài đặt (Load unpacked)

1. Mở Chrome/Edge → Extensions → bật **Developer mode**.
2. Chọn **Load unpacked** → trỏ tới thư mục repo này.
3. Mở `https://www.facebook.com/messages/` và vào một cuộc trò chuyện.

## Cách dùng panel

Floating panel nằm góc phải:

1. **Scan (Dry-run)**: Quét và highlight các tin nhắn sẽ xóa (không xóa).
2. **Delete Selected**: Yêu cầu xác nhận 2 bước (gõ `DELETE` + bấm nút).
3. **Pause/Resume**: Tạm dừng/tiếp tục.
4. **Stop**: Dừng ngay lập tức.

Tùy chọn:

- **Chỉ tin nhắn tôi gửi**: Ưu tiên lọc tin do bạn gửi.
- **Giới hạn số tin nhắn mỗi lần**: Mặc định 50.
- **Tốc độ**: Chậm/Vừa/Nhanh (delay ngẫu nhiên 400–1200ms).
- **Chế độ xóa**: Xóa từng tin nhắn hoặc xóa toàn bộ cuộc trò chuyện (có xác nhận).

## Giới hạn & Troubleshooting

- UI Facebook thay đổi: nếu không tìm thấy menu hoặc nút Remove/Delete/xóa cuộc trò chuyện, extension sẽ **dừng** và log lỗi.
- Nếu phát hiện CAPTCHA/blocked UI, extension sẽ **dừng** để an toàn.
- Bạn có thể xem log trong panel để biết chính xác bước nào lỗi.
- Ngôn ngữ hỗ trợ: **Tiếng Việt** và **English** dựa vào text/aria-label phổ biến.

## Checklist test (manual)

- [ ] Scan thấy đúng số tin nhắn “của tôi”.
- [ ] Xóa thử 5 tin nhắn.
- [ ] Pause/Resume hoạt động.
- [ ] Stop ngay lập tức.
- [ ] Không xóa quá giới hạn đã đặt.
- [ ] Dừng nếu không tìm thấy menu/nút Remove/Delete.

## Debug gợi ý

- Mở DevTools Console để xem log và DOM.
- Kiểm tra aria-label/role của message, menu, và button.
- Nếu selector không khớp, cập nhật fallback text trong `content.js`.
