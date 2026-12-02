import { isApiError, type ApiErrorCode } from "@/shared/api";

const MESSAGES: Record<ApiErrorCode, string> = {
  invalid_request: "Сервер не принял параметры фрагмента.",
  invalid_url: "Это не ссылка на ролик YouTube.",
  video_unavailable:
    "Ролик недоступен: удалён, заблокирован или ссылка с ошибкой.",
  private_video: "Это приватный ролик — его нельзя скачать.",
  age_restricted:
    "Ролик с возрастным ограничением: без входа в аккаунт YouTube его не отдаёт.",
  bot_check:
    "YouTube просит подтвердить, что вы не бот. Подождите пару минут и попробуйте снова.",
  live_not_supported: "Идущие трансляции не поддерживаются — дождитесь записи.",
  format_unavailable: "Нужное качество недоступно — выберите другое.",
  out_of_range: "Начало фрагмента за пределами ролика.",
  download_failed: "Не удалось скачать фрагмент.",
  clip_not_found: "Фрагмент устарел — вырежьте его заново.",
  media_not_found: "Файл не найден в медиатеке.",
  unsupported_media: "Этот файл не поддерживается.",
  media_in_use: "Файл используется в проектах.",
  project_not_found: "Проект не найден.",
  export_failed: "Не удалось собрать видео.",
  export_not_found: "Экспорт не найден.",
  network: "Нет связи с сервером. Запущен ли npm run dev?",
  server_error: "Сервер нарезки не отвечает. Запущен ли npm run dev?",
};

/** Текст ошибки для человека; для сбоев yt-dlp — с технической деталью. */
export function errorMessage(error: unknown): {
  title: string;
  detail?: string;
} {
  if (!isApiError(error)) return { title: "Что-то пошло не так." };
  const title = MESSAGES[error.code];
  const showDetail =
    error.code === "download_failed" || error.code === "invalid_request";
  return showDetail && error.message
    ? { title, detail: error.message }
    : { title };
}
