# Подробная инструкция по сборке автономного Windows-приложения «ПланПро» (`.exe` / `.msi`)

**«ПланПро»** настроен как нативное desktop-приложение на базе **Tauri 2** + **React / TypeScript** + встроенный **SQLite (WAL)**.  
Для работы готового приложения на компьютере пользователя **не требуются** интернет, Node.js, Rust или внешние DLL-библиотеки SQLite.

---

## Как работает локальная база данных

При первом запуске `ПланПро.exe` автоматически создаёт папку **`Документы\Plan`** в профиле текущего пользователя Windows:

```text
C:\Users\<ИмяПользователя>\Documents\Plan\
├── Database\
│   └── planpro.db      # Основная локальная база SQLite (WAL, sync=FULL)
├── Backups\            # Автоматические и ручные копии (.json + .db)
├── Imports\            # Файлы импорта сотрудников
├── Exports\            # Выгруженные планы и таблицы
├── Attachments\        # Вложения
├── Plans\              # Подложки и схемы этажей
└── Settings\           # Настройки
```

### Перенос базы на другой компьютер
1. Закройте «ПланПро».
2. Скопируйте всю папку `Документы\Plan` на новый ПК по тому же пути (либо используйте кнопку **«Выгрузить базу JSON» / «Загрузить базу JSON»** в разделе **«Настройки»**).
3. Запустите «ПланПро» — все сотрудники, локации, планы и оргструктура откроются сразу.

---

## Вариант 1. Облачная сборка `.exe` и `.msi` через GitHub Actions (рекомендуется)

Подходит, если на вашем ПК **не установлены** Rust, Visual Studio Build Tools и Node.js. Сборка выполняется бесплатно на облачном сервере `windows-latest`.

### Шаг 1. Выгрузите проект в GitHub
1. В окне AI Studio нажмите кнопку **GitHub**.
2. Авторизуйтесь в своём аккаунте GitHub и создайте новый репозиторий (можно **Private**).
3. Выполните синхронизацию (Push) — в репозиторий попадут весь исходный код, папка `src-tauri/` и готовый файл `.github/workflows/build-windows.yml`.

### Шаг 2. Запустите сборку
1. Откройте ваш репозиторий на сайте GitHub.
2. Перейдите во вкладку **Actions**.
3. В левом меню выберите workflow **«Build Windows Desktop Installer (ПланПро)»**.
4. Нажмите кнопку **Run workflow** → выберите ветку `main` → нажмите **Run workflow**.
5. Дождитесь завершения всех шагов (первая сборка занимает около **6–10 минут**, последующие быстрее за счёт кэша Rust и npm).

> **Примечание:** если GitHub покажет сообщение о том, что Actions отключены в репозитории, перейдите в **Settings → Actions → General** и включите **Allow all actions and reusable workflows**.

### Шаг 3. Скачайте готовые установщики
1. Откройте завершённый запуск (с зелёной галочкой ✅).
2. Прокрутите страницу вниз до блока **Artifacts**.
3. Скачайте архив **`PlanPro-Windows-Installers`** и распакуйте его. Внутри будут:
   - **`ПланПро_1.0.0_x64-setup.exe`** — установщик NSIS (устанавливается для текущего пользователя без прав администратора).
   - **`ПланПро_1.0.0_x64_ru-RU.msi`** — пакет MSI для корпоративного развёртывания (GPO / SCCM / Intune).

### Автоматическая сборка новых версий по тегу
При создании Git-тега формата `v*` (например, `v1.0.1`) сборка запустится автоматически:

```bash
git tag v1.0.1
git push origin v1.0.1
```

---

## Вариант 2. Локальная сборка на Windows 10 / 11

### Шаг 1. Установите необходимые инструменты
Выполните установку (можно через официальные сайты или через `winget` в PowerShell):

1. **Node.js 22 LTS** — https://nodejs.org/
2. **Rust (`rustup`)** — https://rustup.rs/ (выберите вариант по умолчанию: `x86_64-pc-windows-msvc`).
3. **Microsoft C++ Build Tools** — https://visualstudio.microsoft.com/visual-cpp-build-tools/  
   В установщике обязательно отметьте компонент: **«Разработка классических приложений на C++»** (*Desktop development with C++*).
4. **Microsoft Edge WebView2 Runtime** — в Windows 11 уже встроен. Для Windows 10 можно скачать с https://developer.microsoft.com/microsoft-edge/webview2/

Проверка установки в **новом** окне PowerShell:

```powershell
node -v
npm -v
rustc --version
cargo --version
```

### Шаг 2. Установите зависимости проекта
Откройте PowerShell в корне папки проекта:

```powershell
npm install
```

### Шаг 3. Запуск в режиме разработки (необязательно)
Если нужно проверить desktop-окно без сборки установщика:

```powershell
npm run tauri:dev
```

### Шаг 4. Сборка готового установщика `.exe` и `.msi`

```powershell
npm run tauri:build
```

Готовые файлы появятся в папках:
- `src-tauri\target\release\bundle\nsis\ПланПро_1.0.0_x64-setup.exe`
- `src-tauri\target\release\bundle\msi\ПланПро_1.0.0_x64_ru-RU.msi`

Портативный исполняемый файл без установщика:
- `src-tauri\target\release\planpro.exe`

---

## Решение частых ошибок при сборке

| Проблема | Причина и решение |
|---|---|
| `error: linker link.exe not found` | Не установлены **Microsoft C++ Build Tools** (нужна галочка *Desktop development with C++*). После установки перезапустите PowerShell. |
| `failed to run custom build command for rusqlite` | Обычно решается обновлением Rust (`rustup update stable`) и установленными C++ Build Tools. |
| `Missing WebView2` на старой Windows 10 | Установите **Evergreen WebView2 Runtime** на целевой ПК (либо переключите `webviewInstallMode` в `src-tauri/tauri.conf.json`). |
| Предупреждение SmartScreen при запуске `.exe` | Установщик не подписан EV-сертификатом. Нажмите **«Подробнее» → «Выполнить в любом случае»**, либо подпишите `.exe`/`.msi` корпоративным сертификатом (Signtool). |
| GitHub Actions не находит `package-lock.json` | Если вы выгрузили проект без `package-lock.json`, один раз выполните `npm install` локально и закоммитьте `package-lock.json`, либо замените `npm ci` на `npm install` в `.github/workflows/build-windows.yml`. |
| Хочу сменить иконку приложения | Замените файлы в `src-tauri/icons/` (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`) или выполните `npx @tauri-apps/cli icon path/to/logo.png`. |

---

## Основные файлы desktop-конфигурации

- `src-tauri/Cargo.toml` — зависимости Rust (`tauri 2`, `rusqlite bundled`, `serde`, `dirs`, `chrono`).
- `src-tauri/tauri.conf.json` — имя, размер окна, идентификатор, локаль и параметры NSIS/MSI.
- `src-tauri/src/lib.rs` — создание `Документы\Plan`, работа с SQLite (WAL), резервное копирование и открытие папки в Проводнике.
- `src/utils/tauriBridge.ts` — безопасный IPC-мост между React и Rust (при запуске в браузере автоматически работает резервный режим IndexedDB).
- `.github/workflows/build-windows.yml` — сценарий облачной сборки установщиков Windows.
