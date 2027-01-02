/** @typedef {'en' | 'vi'} Language */

/** The app's texts, in English and Vietnamese. */
const TEXTS = {
  // The same as in MindFlow for Android.
  app_name: ['MindFlow', 'MindFlow'],
  maps_title: ['My Mind Maps', 'Sơ đồ của tôi'],
  empty_hint: [
    'No mind maps yet.\nPress + to start brainstorming!',
    'Chưa có sơ đồ nào.\nNhấn + để bắt đầu brainstorm!',
  ],
  new_map: ['New mind map', 'Sơ đồ tư duy mới'],
  default_map_title: ['New Mind Map', 'Sơ đồ tư duy mới'],
  map_name_hint: ['Map name', 'Tên sơ đồ'],
  central_topic: ['Central Topic', 'Chủ đề trung tâm'],
  create: ['Create', 'Tạo'],
  rename: ['Rename', 'Đổi tên'],
  delete: ['Delete', 'Xóa'],
  cancel: ['Cancel', 'Hủy'],
  ok: ['OK', 'OK'],
  more_options: ['More options', 'Tùy chọn khác'],
  delete_map_confirm: [
    'Delete “{0}”? This cannot be undone.',
    'Xóa “{0}”? Hành động này không thể hoàn tác.',
  ],
  topics_count: ['{0} topics · {1}', '{0} chủ đề · {1}'],
  map_not_found: ['Mind map not found', 'Không tìm thấy sơ đồ'],
  undo: ['Undo', 'Hoàn tác'],
  redo: ['Redo', 'Làm lại'],
  fit_screen: ['Fit to screen', 'Vừa màn hình'],
  auto_arrange: ['Auto arrange', 'Tự động sắp xếp lại'],
  export_png: ['Export PNG', 'Xuất ảnh PNG'],
  share: ['Share', 'Chia sẻ'],
  add_child: ['Add subtopic', 'Thêm chủ đề con'],
  add_sibling: ['Add topic', 'Thêm chủ đề ngang cấp'],
  edit_topic: ['Edit topic', 'Sửa chủ đề'],
  new_topic: ['New topic', 'Chủ đề mới'],
  pick_color: ['Branch color', 'Màu nhánh'],
  auto_color: ['Auto', 'Tự động'],
  add_link: ['Connect topics', 'Nối chủ đề'],
  link_hint: ['Choose the topic to connect to', 'Chọn chủ đề đích để nối'],
  link_exists: ['These topics are already connected', 'Hai chủ đề này đã được nối'],
  edit_link_label: ['Connection note', 'Ghi chú đường nối'],
  link_label_hint: ['Enter note (leave empty to remove)', 'Nhập ghi chú (để trống để xóa)'],
  collapse_toggle: ['Collapse or expand', 'Thu gọn / mở rộng'],
  delete_node: ['Delete topic', 'Xóa chủ đề'],
  delete_node_confirm: ['Delete this branch ({0} topics)?', 'Xóa nhánh này ({0} chủ đề)?'],
  cannot_delete_root: ['The central topic cannot be deleted', 'Không thể xóa chủ đề trung tâm'],

  // The same as in MindFlow for Windows.
  back: ['Back', 'Quay lại'],
  edit: ['Edit', 'Sửa'],
  other_language: ['Tiếng Việt', 'English'],
  one_topic: ['1 topic · {0}', '1 chủ đề · {0}'],
  just_now: ['just now', 'vừa xong'],
  minute_ago: ['1 minute ago', '1 phút trước'],
  minutes_ago: ['{0} minutes ago', '{0} phút trước'],
  hour_ago: ['1 hour ago', '1 giờ trước'],
  hours_ago: ['{0} hours ago', '{0} giờ trước'],
  yesterday: ['yesterday', 'hôm qua'],
  days_ago: ['{0} days ago', '{0} ngày trước'],
  delete_link: ['Delete connection', 'Xóa đường nối'],
  zoom_in: ['Zoom in', 'Phóng to'],
  zoom_out: ['Zoom out', 'Thu nhỏ'],
  zoom_reset: ['Actual size', 'Cỡ thật (100%)'],
  autosaved: [
    'Saved. Changes are always saved automatically.',
    'Đã lưu. Mọi thay đổi luôn được lưu tự động.',
  ],
  save_failed: ['Could not save the mind map: {0}', 'Không lưu được sơ đồ: {0}'],
  export_failed: ['Could not export the image: {0}', 'Không xuất được ảnh: {0}'],
  discard_confirm: [
    'Your last changes could not be saved. Close anyway and lose them?',
    'Chưa lưu được các thay đổi cuối. Vẫn đóng và bỏ các thay đổi đó?',
  ],
  discard: ['Close anyway', 'Vẫn đóng'],
  shift_enter_hint: ['Shift+Enter for a new line', 'Shift+Enter để xuống dòng'],
  color_0: ['Blue', 'Xanh dương'],
  color_1: ['Green', 'Xanh lục'],
  color_2: ['Red', 'Đỏ'],
  color_3: ['Orange', 'Cam'],
  color_4: ['Purple', 'Tím'],
  color_5: ['Teal', 'Xanh ngọc'],
  color_6: ['Pink', 'Hồng'],
  color_7: ['Cyan', 'Xanh lơ'],

  // Only on the web.
  close: ['Close', 'Đóng'],
  map: ['Mind map', 'Sơ đồ'],
  image_saved: ['Image downloaded', 'Đã tải ảnh về máy'],
  file_saved: ['File downloaded', 'Đã tải file về máy'],
  save_file: ['Save as file', 'Lưu thành file'],
  back_up: ['Back up all maps', 'Sao lưu tất cả sơ đồ'],
  backup_name: ['backup', 'sao lưu'],
  load_maps: ['Load maps from this device', 'Nạp sơ đồ từ máy'],
  load_hint: [
    'Choose files that MindFlow has saved or backed up (.json), or a folder with such files. You can also drag them onto this page.',
    'Chọn file sơ đồ hoặc file sao lưu của MindFlow (.json), hoặc cả thư mục chứa các file đó. Bạn cũng có thể kéo thả chúng vào trang này.',
  ],
  windows_maps_hint: [
    'MindFlow for Windows keeps its maps in the folder below. Copy its path, press “Choose folder”, paste it there and press Enter twice. That window shows no files, so the folder looks empty.',
    'MindFlow cho Windows để sơ đồ trong thư mục dưới đây. Hãy sao chép đường dẫn, bấm “Chọn thư mục”, dán vào đó rồi bấm Enter hai lần. Cửa sổ ấy không hiện file nên thư mục trông như trống.',
  ],
  upload_hint: [
    'If the browser asks whether to upload the files, you can agree: they are only read on this device and sent nowhere.',
    'Nếu trình duyệt hỏi có tải các file lên không, bạn cứ đồng ý: chúng chỉ được đọc trên máy này, không gửi đi đâu.',
  ],
  choose_files: ['Choose files', 'Chọn file'],
  choose_folder: ['Choose folder', 'Chọn thư mục'],
  copy: ['Copy', 'Sao chép'],
  copied: ['Copied', 'Đã chép'],
  loading: ['Loading maps…', 'Đang nạp sơ đồ…'],
  maps_loaded: ['Maps loaded: {0}', 'Đã nạp {0} sơ đồ'],
  maps_same: ['Already here: {0}', '{0} sơ đồ đã có sẵn'],
  not_a_map: ['“{0}” is not a MindFlow map', '“{0}” không phải là file sơ đồ MindFlow'],
  file_unreadable: ['Could not read “{0}”: {1}', 'Không đọc được “{0}”: {1}'],
  files_skipped: ['Files without MindFlow maps: {0}', 'Bỏ qua {0} file không phải sơ đồ MindFlow'],
  no_maps_found: ['No MindFlow maps were found there', 'Không tìm thấy sơ đồ MindFlow nào ở đó'],
  map_differs: ['Map already here', 'Sơ đồ này đã có'],
  map_differs_question: [
    '“{0}” in the file differs from the one here. Keep both, or replace the one here?',
    '“{0}” trong file khác với bản đang có ở đây. Giữ cả hai, hay thay bản đang có?',
  ],
  maps_differ_question: [
    '{0} maps in the file differ from the ones here. Keep both, or replace the ones here?',
    '{0} sơ đồ trong file khác với bản đang có ở đây. Giữ cả hai, hay thay các bản đang có?',
  ],
  map_versions: ['In the file: {0}. Here: {1}.', 'Trong file: {0}. Ở đây: {1}.'],
  maps_versions: [
    'Newer in the file: {0}. Older or just as old: {1}.',
    'Bản trong file mới hơn: {0} sơ đồ. Cũ hơn hoặc cùng lúc: {1} sơ đồ.',
  ],
  keep_both: ['Keep both', 'Giữ cả hai'],
  replace: ['Replace', 'Thay thế'],
  title_from_file: ['{0} (from file)', '{0} (từ file)'],
  load_failed: ['Could not open the maps: {0}', 'Không mở được sơ đồ: {0}'],
  install: ['Install app', 'Cài ứng dụng'],
  install_offer: [
    'Install MindFlow to open it like any other app, even without a network.',
    'Cài MindFlow vào máy để mở như ứng dụng, dùng được cả khi không có mạng.',
  ],
  install_offer_ios: [
    'Add MindFlow to the Home Screen before you start, so your maps are kept.',
    'Hãy thêm MindFlow vào Màn hình chính trước khi dùng để sơ đồ được giữ lâu dài.',
  ],
  install_how: ['Show me how', 'Xem cách cài'],
  install_step_share: [
    'Open this page in Safari and tap Share, which may be behind the ⋯ button:',
    'Mở trang này bằng Safari rồi bấm Chia sẻ, nút này có thể nằm sau nút ⋯:',
  ],
  install_step_add: ['Choose “Add to Home Screen”.', 'Chọn “Thêm vào MH chính”.'],
  install_step_open: ['Open MindFlow from the Home Screen.', 'Mở MindFlow từ Màn hình chính.'],
  update_ready: ['A new version is ready', 'Đã có bản mới'],
  update: ['Update', 'Cập nhật'],
};

/** @typedef {keyof typeof TEXTS} TextKey */

/** @type {Language} */
let language = 'en';

export const textKeys = /** @type {TextKey[]} */ (Object.keys(TEXTS));

export const getLanguage = () => language;

/** @param {Language} value */
export function setLanguage(value) {
  language = value;
}

/**
 * Vietnamese if the browser knows that the user reads it, or is set up for Vietnam, even with English menus.
 * @returns {Language}
 */
export const preferredLanguage = () =>
  navigator.languages.some((tag) => /^vi\b/i.test(tag)) ||
  /^Asia\/(Ho_Chi_Minh|Saigon)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)
    ? 'vi'
    : 'en';

/**
 * @param {TextKey} key
 * @param {...(string | number)} values What to put in place of {0}, {1} and so on.
 */
export const t = (key, ...values) =>
  TEXTS[key][language === 'vi' ? 1 : 0].replace(/\{(\d)\}/g, (_, i) => String(values[i]));

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * How long ago something happened, to the minute, or its date after a week.
 * @param {number} then
 * @param {number} now
 */
export function relativeTime(then, now = Date.now()) {
  const age = now - then;
  if (age < MINUTE) return t('just_now');
  if (age < HOUR) return count('minute_ago', 'minutes_ago', Math.floor(age / MINUTE));
  if (age < DAY) return count('hour_ago', 'hours_ago', Math.floor(age / HOUR));

  // Rounded, because a day with a clock change is an hour longer or shorter.
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
  if (days < 7) return count('yesterday', 'days_ago', days);
  return language === 'vi'
    ? new Date(then).toLocaleDateString('en-GB')
    : new Date(then).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

/** @param {number} time */
const startOfDay = (time) => new Date(time).setHours(0, 0, 0, 0);

/**
 * @param {TextKey} one
 * @param {TextKey} many
 * @param {number} number
 */
const count = (one, many, number) => (number === 1 ? t(one) : t(many, number));
