# Noctune Store

Темы и расширения для [Noctune](https://github.com/PleaseSuffer/NoctunePlayer): исходники, готовые пакеты и подписанные каталоги.

## Установка

Используйте магазин Noctune или скачайте пакет из [addons/distribution](addons/distribution) кнопкой **Download raw file**. Расширения имеют формат `.noctaddon`, темы — `.noctheme`. Совместимость и разрешения проверяются перед установкой.

## Структура

| Путь | Содержимое |
| --- | --- |
| `addons/official/`, `addons/community/` | Исходники расширений |
| `themes/official/`, `themes/community/` | Исходники тем |
| `addons/distribution/<id>/<version>/` | Версионные пакеты |
| `addons/previews/<id>/<version>/` | Видео WebM и метаданные |
| `addons/catalog/` | Подписанные каталоги и индекс превью |
| `inventory.json` | Все версии файлов, размеры и SHA-256 |
| `docs/` | SDK и публикация |
| `scripts/`, `src/` | Сборка и проверка контрактов |

Пакеты и превью хранятся в Git и загружаются через GitHub Raw. Отдельный Release для обновления дополнения не требуется. Опубликованные версии неизменяемы; старые файлы сохраняются для установок и кешей.

## Проверка

Требуется Node.js 22+. Зависимости для проверок не нужны:

```sh
npm test
npm run verify
```

Проверяются подписи, структура пакетов, все локальные файлы, размеры, SHA-256 и соответствие реестру. После публикации `npm run verify:remote` проверяет скачивание точных байтов без авторизации.

## Документация

- [Публикация и версии](docs/extensions-publishing.md)
- [SDK расширений v1](docs/extensions-api-v1.md), [v2](docs/extensions-api-v2.md)
- [Разрешения](docs/extensions-permissions-v1.md)
- [SDK тем v1](docs/themes-api-v1.md), [v2](docs/themes-api-v2.md)
- [Анимированные превью](docs/theme-animated-previews.md)
- [Предложить дополнение](https://github.com/PleaseSuffer/NoctuneStore/issues/new?template=extension-submission.yml)

Порядок подачи и рассмотрения заявок: [CONTRIBUTING.md](CONTRIBUTING.md).

## Лицензии и авторство

Основная лицензия — [MIT](LICENSE). Отдельные материалы имеют собственные условия в `SOURCES.txt`, README и `license.txt`. Официальные материалы используют имя `Noctune`; проектные материалы сообщества — `Noctune Community`. Сторонние авторы сохраняют своё имя. Статус издателя определяется подписью и каналом каталога, а не именем автора.
