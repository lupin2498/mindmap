using System;
using System.Collections.Generic;
using System.Globalization;

namespace MindFlow.Localization;

public enum Language
{
    English,
    Vietnamese,
}

/// <summary>The app's texts in both languages.</summary>
public static class Loc
{
    private static readonly Dictionary<string, (string English, string Vietnamese)> Texts =
        new Dictionary<string, (string, string)>
        {
            // From MindFlow for Android.
            ["app_name"] = ("MindFlow", "MindFlow"),
            ["maps_title"] = ("My Mind Maps", "Sơ đồ của tôi"),
            ["empty_hint"] = (
                "No mind maps yet.\nClick + to start brainstorming!",
                "Chưa có sơ đồ nào.\nNhấn + để bắt đầu brainstorm!"),
            ["new_map"] = ("New mind map", "Sơ đồ tư duy mới"),
            ["default_map_title"] = ("New Mind Map", "Sơ đồ tư duy mới"),
            ["map_name_hint"] = ("Map name", "Tên sơ đồ"),
            ["central_topic"] = ("Central Topic", "Chủ đề trung tâm"),
            ["create"] = ("Create", "Tạo"),
            ["rename"] = ("Rename", "Đổi tên"),
            ["delete"] = ("Delete", "Xóa"),
            ["cancel"] = ("Cancel", "Hủy"),
            ["ok"] = ("OK", "OK"),
            ["more_options"] = ("More options", "Tùy chọn khác"),
            ["delete_map_confirm"] = (
                "Delete “{0}”? This cannot be undone.",
                "Xóa “{0}”? Hành động này không thể hoàn tác."),
            ["topics_count"] = ("{0} topics · {1}", "{0} chủ đề · {1}"),
            ["map_not_found"] = ("Mind map not found", "Không tìm thấy sơ đồ"),
            ["generic_error"] = ("Something went wrong", "Đã xảy ra lỗi"),
            ["undo"] = ("Undo", "Hoàn tác"),
            ["redo"] = ("Redo", "Làm lại"),
            ["fit_screen"] = ("Fit to screen", "Vừa màn hình"),
            ["auto_arrange"] = ("Auto arrange", "Tự động sắp xếp lại"),
            ["export_png"] = ("Export PNG", "Xuất ảnh PNG"),
            ["export_done"] = ("Image saved to Pictures\\MindFlow", "Đã lưu ảnh vào Pictures\\MindFlow"),
            ["add_child"] = ("Add subtopic", "Thêm chủ đề con"),
            ["add_sibling"] = ("Add topic", "Thêm chủ đề ngang cấp"),
            ["edit_topic"] = ("Edit topic", "Sửa chủ đề"),
            ["new_topic"] = ("New topic", "Chủ đề mới"),
            ["pick_color"] = ("Branch color", "Màu nhánh"),
            ["auto_color"] = ("Auto", "Tự động"),
            ["add_link"] = ("Connect topics", "Nối chủ đề"),
            ["link_hint"] = (
                "Click the target topic to connect (Esc to cancel)",
                "Nhấp vào chủ đề đích để nối (Esc để hủy)"),
            ["link_exists"] = ("These topics are already connected", "Hai chủ đề này đã được nối"),
            ["edit_link_label"] = ("Connection note", "Ghi chú đường nối"),
            ["link_label_hint"] = ("Enter note (leave empty to remove)", "Nhập ghi chú (để trống để xóa)"),
            ["collapse_toggle"] = ("Collapse or expand", "Thu gọn / mở rộng"),
            ["delete_node"] = ("Delete topic", "Xóa chủ đề"),
            ["delete_node_confirm"] = ("Delete this branch ({0} topics)?", "Xóa nhánh này ({0} chủ đề)?"),
            ["cannot_delete_root"] = ("The central topic cannot be deleted", "Không thể xóa chủ đề trung tâm"),

            // Only on Windows.
            ["back"] = ("Back", "Quay lại"),
            ["edit"] = ("Edit", "Sửa"),
            ["other_language"] = ("Tiếng Việt", "English"),
            ["one_topic"] = ("1 topic · {0}", "1 chủ đề · {0}"),
            ["just_now"] = ("just now", "vừa xong"),
            ["minute_ago"] = ("1 minute ago", "1 phút trước"),
            ["minutes_ago"] = ("{0} minutes ago", "{0} phút trước"),
            ["hour_ago"] = ("1 hour ago", "1 giờ trước"),
            ["hours_ago"] = ("{0} hours ago", "{0} giờ trước"),
            ["yesterday"] = ("yesterday", "hôm qua"),
            ["days_ago"] = ("{0} days ago", "{0} ngày trước"),
            ["date"] = ("MMM d, yyyy", "dd/MM/yyyy"),
            ["open_folder"] = ("Open folder", "Mở thư mục"),
            ["delete_link"] = ("Delete connection", "Xóa đường nối"),
            ["zoom_in"] = ("Zoom in", "Phóng to"),
            ["zoom_out"] = ("Zoom out", "Thu nhỏ"),
            ["zoom_reset"] = ("Actual size", "Cỡ thật (100%)"),
            ["autosaved"] = ("Saved. Changes are always saved automatically.", "Đã lưu. Mọi thay đổi luôn được lưu tự động."),
            ["save_failed"] = ("Could not save the mind map: {0}", "Không lưu được sơ đồ: {0}"),
            ["export_failed"] = ("Could not export the image: {0}", "Không xuất được ảnh: {0}"),
            ["discard_confirm"] = (
                "Your last changes could not be saved. Close anyway and lose them?",
                "Chưa lưu được các thay đổi cuối. Vẫn đóng và bỏ các thay đổi đó?"),
            ["discard"] = ("Close anyway", "Vẫn đóng"),
            ["shift_enter_hint"] = ("Shift+Enter for a new line", "Shift+Enter để xuống dòng"),
            ["color_0"] = ("Blue", "Xanh dương"),
            ["color_1"] = ("Green", "Xanh lục"),
            ["color_2"] = ("Red", "Đỏ"),
            ["color_3"] = ("Orange", "Cam"),
            ["color_4"] = ("Purple", "Tím"),
            ["color_5"] = ("Teal", "Xanh ngọc"),
            ["color_6"] = ("Pink", "Hồng"),
            ["color_7"] = ("Cyan", "Xanh lơ"),
        };

    public static Language Language { get; set; }

    public static IEnumerable<string> Keys => Texts.Keys;

    public static string T(string key) =>
        Language == Language.Vietnamese ? Texts[key].Vietnamese : Texts[key].English;

    public static string T(string key, params object[] args) =>
        string.Format(CultureInfo.InvariantCulture, T(key), args);

    /// <summary>How long ago something happened, to the minute, or its date after a week.</summary>
    public static string RelativeTime(DateTime then, DateTime now)
    {
        TimeSpan age = now - then;
        if (age < TimeSpan.FromMinutes(1)) return T("just_now");
        if (age < TimeSpan.FromHours(1)) return Count("minute_ago", "minutes_ago", (int)age.TotalMinutes);
        if (age < TimeSpan.FromDays(1)) return Count("hour_ago", "hours_ago", (int)age.TotalHours);
        int days = (now.Date - then.Date).Days;
        return days < 7
            ? Count("yesterday", "days_ago", days)
            : then.ToString(T("date"), CultureInfo.InvariantCulture);
    }

    private static string Count(string one, string many, int count) => count == 1 ? T(one) : T(many, count);
}
