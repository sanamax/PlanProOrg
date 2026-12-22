# Сборка автономного Windows-приложения «ПланПро» (.exe / .msi)

Проект полностью настроен под **Tauri 2** с встроенной локальной базой **SQLite (WAL)** — внешние DLL или интернет для работы готового приложения не требуются.

При первом запуске `ПланПро.exe` автоматически создаёт папку **`Документы\Plan`** и рабочую базу данных:

```text
Документы\Plan
├── Database\planpro.db   (SQLite с режимом WAL и транзакциями)
├── Backups\              (авто- и ручные копии .json + .db)
├── Imports\
├── Exports\
├── Attachments\
├── Plans\
└── Settings\
```

---

## Способ 1. Облачная сборка `.exe` без установки программ (GitHub Actions)

1. Нажмите в AI Studio кнопку **GitHub**, чтобы выгрузить проект в ваш репозиторий.
2. Откройте репозиторий на GitHub → вкладка **Actions** → выберите **Build Windows Desktop Installer (ПланПро)**.
3. Нажмите **Run workflow**.
4. Через 5–8 минут скачайте готовый архив **`PlanPro-Windows-Installers`** с установочными файлами:
   - `ПланПро_1.0.0_x64-setup.exe` (установщик NSIS)
   - `ПланПро_1.0.0_x64_ru-RU.msi` (корпоративный пакет MSI для групповых политик AD)

---

## Способ 2. Локальная сборка на Windows 10/11

Установите:
- **Node.js 22 LTS**
- **Rust (rustup)** — https://rustup.rs/
- **Microsoft C++ Build Tools** (галочка *Desktop development with C++*)
- **WebView2** (в Windows 11 уже встроен)

Выполните в корне проекта:

```powershell
npm install
npm run tauri:build
```

Готовые установщики появятся в папках:
- `src-tauri\target\release\bundle\nsis\` (`.exe`)
- `src-tauri\target\release\bundle\msi\` (`.msi`)

Для запуска в режиме разработки:

```powershell
npm run tauri:dev
```
