export const copy = {
  en: {
    metadataTitle: "Volo AI — Local text-to-speech for desktop",
    metadataDescription:
      "Create speech from text on your own computer with Volo AI. Download the desktop app for macOS, Windows, and Linux.",
    navigation: "Main navigation",
    aboutLink: "Why Volo",
    downloadLink: "Downloads",
    languageLabel: "Language",
    heroEyebrow: "A LOCAL TEXT-TO-SPEECH STUDIO",
    heroTitle: "Your words,",
    heroAccent: "spoken naturally.",
    heroBody:
      "Turn text into speech on your desktop with Volo AI. Your text and generated audio stay on your device.",
    heroAction: "Find your download",
    sourceAction: "Explore on GitHub",
    heroFootnote:
      "Model files download during setup. After that, speech generation runs locally.",
    workflowLabel: "A LOCAL WORKFLOW",
    workflowStatus: "On your machine",
    workflowInput: "01 / YOUR TEXT",
    workflowQuote: "“The quietest tools often do the most important work.”",
    workflowModel: "02 / VOICE MODEL",
    workflowModels: "OmniVoice + VieNeu",
    workflowOutput: "03 / YOUR AUDIO",
    workflowFormats: "WAV · MP3",
    workflowFootnote: "Text in. Audio out. No cloud upload.",
    aboutEyebrow: "MADE FOR PRIVATE WORKFLOWS",
    aboutTitle: "A capable voice studio, close at hand.",
    features: [
      {
        label: "LOCAL BY DEFAULT",
        title: "Your work stays yours.",
        body: "Text, voice files, and generated audio stay on your computer.",
      },
      {
        label: "SET UP ONCE",
        title: "Download models, then work offline.",
        body: "Volo AI downloads its model files during first-run setup. Synthesis runs locally after setup.",
      },
      {
        label: "DESKTOP BUILT",
        title: "One app for three systems.",
        body: "Choose the build for Apple Silicon macOS, Windows x64, or Linux x64.",
      },
    ],
    downloadsEyebrow: "DESKTOP DOWNLOADS",
    downloadsTitle: "Choose your system.",
    downloadsIntro:
      "Installers link directly to the latest stable GitHub release. Pick your system to see the available files.",
    latestRelease: "LATEST STABLE RELEASE",
    publishedOn: "Published",
    releaseNotes: "Release notes",
    noReleaseTitle: "The first stable release is not published yet.",
    noReleaseBody:
      "There are no installers to download yet. Check GitHub Releases for updates.",
    unavailableTitle: "Release details are unavailable right now.",
    unavailableBody:
      "GitHub did not return the latest release. Try again later or check GitHub Releases directly.",
    releasesLink: "View GitHub Releases",
    homeLink: "Home",
    changelogLink: "Changelog",
    changelogMetadataTitle: "Volo AI — Changelog",
    changelogMetadataDescription:
      "Every stable Volo AI release, with notes and direct installer downloads for each version.",
    changelogEyebrow: "RELEASE HISTORY",
    changelogTitle: "Every stable release,",
    changelogAccent: "on the record.",
    changelogIntro:
      "Release notes from the project changelog, with direct installer downloads for each version.",
    changelogEmptyTitle: "No stable release has been published yet.",
    changelogEmptyBody: "Published releases will appear here.",
    changelogDownloadUnavailable:
      "No verified installer is available for this version.",
    featuresLink: "Features",
    featuresCta: "See all features",
    featuresMetadataTitle: "Volo AI — Features",
    featuresMetadataDescription:
      "Local text-to-speech with OmniVoice and VieNeu, clone and design voice profiles, audio history, a CLI, MCP tools, and an optional local API — all on your computer.",
    featuresEyebrow: "WHAT THE APP CAN DO",
    featuresTitle: "A full voice studio,",
    featuresAccent: "on your machine.",
    featuresIntro:
      "Volo AI synthesizes speech locally on macOS, Windows, and Linux. Here are the main features available in the desktop app and its companion tools today.",
    featureGroups: [
      {
        label: "SYNTHESIS",
        title: "Two engines, fully local.",
        intro: "Pick an engine per take; both run entirely on your hardware.",
        items: [
          {
            title: "OmniVoice and VieNeu",
            body: "Choose the OmniVoice or VieNeu provider for each take. Models download once during first-run setup; after that, synthesis works offline.",
          },
          {
            title: "English and Vietnamese",
            body: "Set the synthesis language independently of the interface language.",
          },
          {
            title: "Generation controls",
            body: "Shape output with OmniVoice's advanced options and VieNeu's own sampler settings, including an optional seed for repeatable results.",
          },
          {
            title: "WAV and MP3 export",
            body: "Save every take as a WAV file or a compressed MP3 — VieNeu output stays at 48 kHz, OmniVoice generates at 24 kHz.",
          },
        ],
      },
      {
        label: "VOICE PROFILES",
        title: "Voices you make and keep.",
        intro: "Keep reusable voices in a local library.",
        items: [
          {
            title: "Clone from real audio",
            body: "Create a Clone profile from a reference recording and reuse it across takes.",
          },
          {
            title: "Design a voice in words",
            body: "Describe the sound you want in a Design profile; no audio needed.",
          },
          {
            title: "VieNeu presets",
            body: "Pick named preset voices for VieNeu, or batch-import the bundled preset catalog into profiles.",
          },
          {
            title: "Import audio and seed folders",
            body: "Add your own audio files or whole seed folders straight from Voice Profiles.",
          },
          {
            title: "One local library",
            body: "Profiles live in the app's local data directory. MCP can share them when configured to use that same directory.",
          },
        ],
      },
      {
        label: "AUDIO HISTORY",
        title: "Your output, organized.",
        intro: "Generated files stay in your output folder.",
        items: [
          {
            title: "Playback built in",
            body: "Listen to any take from the History view — WAV and MP3 files both appear, including older ones without saved details.",
          },
          {
            title: "Rename, copy path, delete",
            body: "Rename a take while keeping its extension and metadata, copy its local file path, or delete it after confirmation.",
          },
          {
            title: "Recent takes at hand",
            body: "Workspace keeps the five latest takes of the session ready for replay.",
          },
          {
            title: "Video to subtitles",
            body: "Paste a public YouTube or Facebook link of up to 60 minutes in Transcribe to get a timestamped .srt file, transcribed locally with Whisper.",
          },
        ],
      },
      {
        label: "INTERFACES",
        title: "Beyond the window.",
        intro: "The same engine, wherever you work.",
        items: [
          {
            title: "A terminal CLI",
            body: "The tts command generates speech and manages voice profiles from your shell.",
          },
          {
            title: "MCP server for agents",
            body: "Run the engine as an MCP server; Settings generates copyable setup for Codex CLI, Claude Code, Claude Desktop, Cursor, VS Code / GitHub Copilot, and Zed.",
          },
          {
            title: "Optional local API",
            body: "Start a REST API on 127.0.0.1:8765 from Settings > MCP when local scripts need it. It is off until you start it, uses no token, and stops with the app.",
          },
        ],
      },
      {
        label: "QUIET UPKEEP",
        title: "Maintenance without surprises.",
        intro: "Updates, hardware, and diagnostics on your terms.",
        items: [
          {
            title: "Updates in one click",
            body: "Volo AI checks for a newer stable release when it opens and every 6 hours. Update now downloads and installs it and keeps your models, voices, and audio; a .deb or .rpm install gets a download button instead.",
          },
          {
            title: "Optional NVIDIA runtime",
            body: "Linux x64 runs on CPU by default. From Settings, install the version-matched NVIDIA add-on, about 1.5 GB, which runs audio.cpp with CUDA; if the GPU check fails, synthesis falls back to CPU.",
          },
          {
            title: "Local diagnostics",
            body: "Recent errors stay in bounded local logs. Export a report only when you choose — it redacts your home path and omits your text and audio.",
          },
          {
            title: "English, Vietnamese, and three themes",
            body: "Switch the interface between English and Vietnamese and choose a light, dark, or system theme. The interface language is stored separately from the synthesis language.",
          },
        ],
      },
    ],
    featuresOutroTitle: "Ready when you are.",
    communityEyebrow: "BUILD WITH US",
    communityTitle: "What would make Volo AI better for you?",
    communityBody:
      "Share a feature idea, vote for suggestions you want, or support the project with a star on GitHub.",
    communityNotice:
      "Feature ideas are public on GitHub. Sign in to post, vote, or star the project.",
    suggestFeature: "Suggest a feature",
    starProject: "Star Volo AI",
    featuresOutroBody:
      "Download Volo AI for macOS, Windows, or Linux and keep your voice work local.",
    platforms: {
      macos_arm64: { name: "macOS", architecture: "Apple Silicon · ARM64" },
      windows_x64: { name: "Windows", architecture: "64-bit · x64" },
      linux_x64: { name: "Linux", architecture: "64-bit · x64" },
    },
    downloadFile: "Download",
    recommendedPlatform: "For this computer",
    noBuildYet: "No stable installer has been published for this system yet.",
    missingBuild: "This release has no installer for this system.",
    unableToCheck: "Could not check for an installer.",
    macWarning:
      "macOS builds are currently unsigned and not notarized, so Gatekeeper may show a warning.",
    macHelpTitle: "Having trouble opening Volo AI on Mac?",
    macTrustNotice:
      "Use these steps only for a build downloaded from the official Volo AI GitHub Releases page, and only if you trust the file and believe it has not been altered.",
    openStepOne: "Try opening Volo AI once, then close the warning.",
    openStepTwo:
      "Open System Settings → Privacy & Security. Find the Volo AI message, choose Open Anyway, then confirm.",
    damagedTitle: "If macOS says “Volo AI is damaged”",
    damagedBody:
      "Delete that copy and download it again from the official Releases page. If the warning remains, stop and contact the maintainer. Do not use the Gatekeeper workaround for a damaged-app warning.",
    advancedTitle: "Advanced: temporarily turn off Gatekeeper",
    advancedReason:
      "These builds do not have an Apple Developer ID signature or Apple notarization. That is why macOS cannot verify the developer signature or notarization for Volo AI.",
    advancedRisk:
      "This is a system-wide change. It weakens macOS protection for all apps, not only Volo AI. Use it only for local testing with a build from the official Releases page, then turn Gatekeeper back on immediately. It will not repair an app that is corrupted or altered.",
    advancedDisable: "In Terminal, run this command, then open Volo AI:",
    advancedEnable: "After the one-time open attempt, restore Gatekeeper:",
    advancedCheck: "Confirm macOS reports that assessments are enabled:",
    adminPassword: "macOS may ask for your administrator password.",
    appleSafetyLink: "Apple's app safety guidance",
    appleCommandLink: "Apple's Gatekeeper command guidance",
    footerText: "A local voice studio for your desktop.",
    footerNote: "Built for macOS, Windows, and Linux.",
    heroDownloadFor: "Download for {os}",
    heroOtherSystems: "Other systems",
    stats: [
      {
        "value": "Local",
        "label": "Text and audio stay on your computer"
      },
      {
        "value": "2",
        "label": "Speech engines: VieNeu and OmniVoice"
      },
      {
        "value": "EN · VI",
        "label": "Synthesis and interface languages"
      },
      {
        "value": "MIT",
        "label": "Open source license"
      }
    ],
    whatsNewEyebrow: "NEW IN 0.4.0",
    whatsNewTitle: "Lighter on your machine.",
    whatsNewIntro:
      "Version 0.4.0 drops PyTorch. OmniVoice, Whisper, and VieNeu now all run on the bundled audio.cpp engine, from compact Q8_0 models.",
    whatsNewFigures: [
      {
        label: "OmniVoice memory use",
        before: "7.4 GB",
        after: "1.8 GB",
        note: "Approximate, measured on a 4-core Linux test machine.",
      },
      {
        label: "OmniVoice download",
        before: "4.5 GB",
        after: "2.2 GB",
        note: "Existing installs download the new models once after updating.",
      },
      {
        label: "NVIDIA add-on for Linux",
        before: "4.7 GB",
        after: "1.46 GB",
        note: "Now runs audio.cpp with CUDA.",
      },
    ],
    whatsNewPoints: [
      {
        title: "Free memory when idle",
        body: "Choose in Settings how long an unused model stays loaded: 1, 5, 15, or 30 minutes, or never. The default is 5 minutes.",
      },
      {
        title: "A faster second take",
        body: "VieNeu keeps its model loaded between renders, so the next take starts sooner.",
      },
      {
        title: "Transcribe finds the language",
        body: "Video transcription detects the spoken language by itself.",
      },
      {
        title: "Saved voices keep working",
        body: "Voices you saved in an earlier version work as they are.",
      },
    ],
    whatsNewNote:
      "0.4.0 was tested on GitHub's Linux, Windows, and virtual Mac machines, not yet on a real Mac or NVIDIA card.",
    whatsNewLink: "Read the 0.4.0 notes",
    showcaseEyebrow: "INSIDE THE APP",
    showcaseTitle: "One quiet window for all of it.",
    showcaseNote: "Illustration of the desktop app.",
    showcaseTabsLabel: "App views",
    showcaseSidebar: {
      "workspace": "WORKSPACE",
      "system": "SYSTEM",
      "settings": "Settings",
      "logs": "Logs"
    },
    showcaseViews: [
      {
        "id": "synthesize",
        "tab": "Synthesize",
        "title": "Type, pick a voice, generate.",
        "body": "Choose VieNeu or OmniVoice, the language and the speed, then audition the take and export it as WAV or MP3."
      },
      {
        "id": "transcribe",
        "tab": "Transcribe",
        "title": "Turn a video into subtitles.",
        "body": "Paste a public YouTube or Facebook link of up to 60 minutes to get a timestamped .srt file, transcribed locally with Whisper."
      },
      {
        "id": "profiles",
        "tab": "Voice profiles",
        "title": "Keep the voices you make.",
        "body": "Clone a voice from an audio file or describe one in words, then reuse it in any take."
      },
      {
        "id": "history",
        "tab": "Audio history",
        "title": "Find every take again.",
        "body": "Listen to, rename, and search your WAV and MP3 files. They stay on this device until you delete them."
      }
    ],
    mock: {
      "script": "The quietest tools often do the most important work.",
      "provider": "PROVIDER",
      "language": "LANGUAGE",
      "languageValue": "English",
      "speed": "SPEED",
      "voice": "VOICE",
      "voiceValue": "Auto voice",
      "generate": "Generate speech",
      "characters": "52 CH",
      "export": "Export",
      "videoLink": "VIDEO LINK",
      "transcribeAction": "Transcribe video",
      "srt": [
        [
          "00:00:01,200 --> 00:00:04,100",
          "Welcome back to the channel."
        ],
        [
          "00:00:04,300 --> 00:00:07,900",
          "Today we are trying something new."
        ]
      ],
      "profiles": [
        [
          "My voice",
          "Clone"
        ],
        [
          "Warm, calm, low pitch",
          "Design"
        ],
        [
          "VieNeu preset",
          "Preset"
        ]
      ],
      "history": [
        [
          "intro.mp3",
          "MP3",
          "00:12"
        ],
        [
          "chapter-01.wav",
          "WAV",
          "02:48"
        ],
        [
          "take-03.wav",
          "WAV",
          "00:31"
        ]
      ]
    },
    faqEyebrow: "QUESTIONS",
    faqTitle: "Good to know before you install.",
    faq: [
      {
        "q": "Do I need an internet connection?",
        "a": "Only to download the model files during first-run setup, and for Transcribe, which fetches the video you link. After setup, speech generation runs on your computer."
      },
      {
        "q": "Where does my data go?",
        "a": "Your text, audio, model files, and generated output stay on your computer. Diagnostic reports stay local unless you export one yourself."
      },
      {
        "q": "Which computers can run Volo AI?",
        "a": "macOS on Apple Silicon, Windows x64, and Linux x64. Linux uses the CPU by default; NVIDIA CUDA support is an optional download in Settings."
      },
      {
        "q": "Which engine should I use?",
        "a": "VieNeu v3 Turbo is the default on new installs. OmniVoice is an optional download, recommended on Apple Silicon with 16 GB of RAM or more, or an NVIDIA GPU with 8 GB of VRAM or more."
      },
      {
        "q": "How do I update?",
        "a": "When a newer release is out, Update now in the app downloads and installs it and keeps your models, voices, and audio. Running the one-command install again also updates Volo AI."
      },
      {
        "q": "Can other tools use Volo AI?",
        "a": "Yes. Volo AI includes a CLI, an MCP server for AI assistants, and an optional REST API on 127.0.0.1 that starts only from Settings."
      },
      {
        "q": "Is Volo AI open source?",
        "a": "Yes, under the MIT license. The code and every installer are on GitHub."
      }
    ],
    ctaTitle: "Ready to hear your first take?",
    ctaBody: "Download Volo AI for macOS, Windows, or Linux. Setup downloads the models once, then everything runs on your machine.",
    skipLink: "Skip to main content",
    platformCount: "platforms",
    needDifferentBuild: "Need a different build?",
    quickInstallLabel: "QUICK INSTALL",
    quickInstallTitle: "Or install with one command.",
    quickInstallBody:
      "The script downloads the latest GitHub release, checks its SHA-256, and installs Volo AI without Gatekeeper prompts on macOS. Run the same command again to update.",
    quickInstallUnix: "macOS or Linux · Terminal",
    quickInstallWindows: "Windows · PowerShell",
    copyCommand: "Copy",
    copiedCommand: "Copied",
    macInstallTip:
      "Tip: the one-command install below sets up Volo AI on macOS without this Gatekeeper prompt.",
    supportProject: "Support on Ko-fi",
    openSource: "Open source under the MIT license.",
  },
  vi: {
    metadataTitle: "Volo AI — Chuyển văn bản thành giọng nói trên máy tính",
    metadataDescription:
      "Tạo giọng nói từ văn bản ngay trên máy tính với Volo AI. Tải ứng dụng cho macOS, Windows và Linux.",
    navigation: "Điều hướng chính",
    aboutLink: "Về Volo AI",
    downloadLink: "Tải ứng dụng",
    languageLabel: "Ngôn ngữ",
    heroEyebrow: "CÔNG CỤ CHUYỂN VĂN BẢN THÀNH GIỌNG NÓI CỤC BỘ",
    heroTitle: "Biến câu chữ",
    heroAccent: "thành giọng nói.",
    heroBody:
      "Chuyển văn bản thành giọng nói ngay trên máy tính với Volo AI. Văn bản và âm thanh tạo ra được lưu trên thiết bị của bạn.",
    heroAction: "Chọn bản tải xuống",
    sourceAction: "Xem trên GitHub",
    heroFootnote:
      "Ứng dụng tải các tệp mô hình trong lần thiết lập đầu tiên. Sau đó, việc tạo giọng nói chạy cục bộ.",
    workflowLabel: "QUY TRÌNH CỤC BỘ",
    workflowStatus: "Chạy trên máy bạn",
    workflowInput: "01 / VĂN BẢN",
    workflowQuote: "“Những công cụ yên lặng nhất thường làm được nhiều điều quan trọng.”",
    workflowModel: "02 / MÔ HÌNH GIỌNG NÓI",
    workflowModels: "OmniVoice + VieNeu",
    workflowOutput: "03 / ÂM THANH",
    workflowFormats: "WAV · MP3",
    workflowFootnote: "Nhập văn bản. Nhận âm thanh. Không tải lên đám mây.",
    aboutEyebrow: "THIẾT KẾ CHO QUY TRÌNH RIÊNG TƯ",
    aboutTitle: "Phòng thu giọng nói, ngay trên máy bạn.",
    features: [
      {
        label: "CỤC BỘ MẶC ĐỊNH",
        title: "Nội dung luôn ở trên máy bạn.",
        body: "Văn bản, tệp giọng nói và âm thanh tạo ra được lưu trên máy tính.",
      },
      {
        label: "THIẾT LẬP MỘT LẦN",
        title: "Tải mô hình, sau đó dùng ngoại tuyến.",
        body: "Volo AI tải các tệp mô hình trong lần thiết lập đầu tiên. Sau đó, việc tổng hợp giọng nói chạy cục bộ.",
      },
      {
        label: "ỨNG DỤNG MÁY TÍNH",
        title: "Một ứng dụng, ba hệ điều hành.",
        body: "Chọn bản dành cho macOS Apple Silicon, Windows x64 hoặc Linux x64.",
      },
    ],
    downloadsEyebrow: "ỨNG DỤNG MÁY TÍNH",
    downloadsTitle: "Chọn hệ điều hành.",
    downloadsIntro:
      "Liên kết tải trỏ thẳng đến GitHub Release ổn định mới nhất. Chọn hệ điều hành để xem các tệp có sẵn.",
    latestRelease: "BẢN ỔN ĐỊNH MỚI NHẤT",
    publishedOn: "Phát hành",
    releaseNotes: "Ghi chú phiên bản",
    noReleaseTitle: "Bản ổn định đầu tiên chưa được phát hành.",
    noReleaseBody:
      "Hiện chưa có bộ cài để tải. Xem GitHub Releases để biết khi có bản mới.",
    unavailableTitle: "Hiện chưa lấy được thông tin bản phát hành.",
    unavailableBody:
      "GitHub chưa trả về bản mới nhất. Hãy thử lại sau hoặc xem trực tiếp GitHub Releases.",
    releasesLink: "Xem GitHub Releases",
    homeLink: "Trang chủ",
    changelogLink: "Nhật ký thay đổi",
    changelogMetadataTitle: "Volo AI — Nhật ký thay đổi",
    changelogMetadataDescription:
      "Mọi bản phát hành ổn định của Volo AI, kèm ghi chú và liên kết tải trực tiếp bộ cài cho từng phiên bản.",
    changelogEyebrow: "LỊCH SỬ PHÁT HÀNH",
    changelogTitle: "Mọi bản ổn định,",
    changelogAccent: "đều được ghi lại.",
    changelogIntro:
      "Ghi chú phát hành từ tệp nhật ký thay đổi của dự án, kèm liên kết tải trực tiếp bộ cài cho từng phiên bản.",
    changelogEmptyTitle: "Chưa có bản ổn định nào được phát hành.",
    changelogEmptyBody: "Các bản phát hành sẽ xuất hiện tại đây.",
    changelogDownloadUnavailable:
      "Chưa có bộ cài đã xác minh cho phiên bản này.",
    featuresLink: "Tính năng",
    featuresCta: "Xem tất cả tính năng",
    featuresMetadataTitle: "Volo AI — Tính năng",
    featuresMetadataDescription:
      "Chuyển văn bản thành giọng nói cục bộ với OmniVoice và VieNeu, hồ sơ giọng Clone và Design, lịch sử âm thanh, CLI, công cụ MCP và API cục bộ tùy chọn — tất cả trên máy của bạn.",
    featuresEyebrow: "KHẢ NĂNG CỦA ỨNG DỤNG",
    featuresTitle: "Phòng thu đầy đủ,",
    featuresAccent: "ngay trên máy bạn.",
    featuresIntro:
      "Volo AI tổng hợp giọng nói cục bộ trên macOS, Windows và Linux. Dưới đây là các tính năng chính của ứng dụng và công cụ đi kèm hiện nay.",
    featureGroups: [
      {
        label: "TỔNG HỢP GIỌNG NÓI",
        title: "Hai engine, chạy hoàn toàn cục bộ.",
        intro: "Chọn engine cho từng lần tạo; cả hai đều chạy trên phần cứng của bạn.",
        items: [
          {
            title: "OmniVoice và VieNeu",
            body: "Chọn provider OmniVoice hoặc VieNeu cho mỗi lần tạo. Mô hình chỉ tải một lần trong thiết lập đầu tiên; sau đó việc tổng hợp chạy ngoại tuyến.",
          },
          {
            title: "Tiếng Anh và tiếng Việt",
            body: "Đặt ngôn ngữ tổng hợp độc lập với ngôn ngữ giao diện.",
          },
          {
            title: "Điều khiển quá trình tạo",
            body: "Tinh chỉnh âm thanh với các tùy chọn nâng cao của OmniVoice và bộ tham số sampler riêng của VieNeu, gồm cả seed tùy chọn để tái tạo kết quả.",
          },
          {
            title: "Xuất WAV và MP3",
            body: "Lưu mỗi lần tạo thành tệp WAV hoặc MP3 nén — âm thanh VieNeu giữ nguyên 48 kHz, OmniVoice tạo ở 24 kHz.",
          },
        ],
      },
      {
        label: "HỒ SƠ GIỌNG NÓI",
        title: "Giọng do bạn tạo và giữ lại.",
        intro: "Lưu các giọng có thể dùng lại trong thư viện cục bộ.",
        items: [
          {
            title: "Clone từ âm thanh thật",
            body: "Tạo hồ sơ Clone từ một bản ghi tham chiếu và dùng lại cho các lần tạo sau.",
          },
          {
            title: "Design bằng lời mô tả",
            body: "Mô tả giọng bạn muốn trong hồ sơ Design; không cần âm thanh mẫu.",
          },
          {
            title: "Preset VieNeu",
            body: "Chọn giọng preset có sẵn cho VieNeu, hoặc nhập hàng loạt danh mục preset đi kèm thành hồ sơ.",
          },
          {
            title: "Nhập âm thanh và thư mục seed",
            body: "Thêm tệp âm thanh của bạn hoặc cả thư mục seed ngay trong Voice Profiles.",
          },
          {
            title: "Một thư viện cục bộ",
            body: "Hồ sơ được lưu trong thư mục dữ liệu cục bộ của ứng dụng. MCP có thể dùng chung nếu được cấu hình trỏ đến đúng thư mục đó.",
          },
        ],
      },
      {
        label: "LỊCH SỬ ÂM THANH",
        title: "Kết quả của bạn, luôn ngăn nắp.",
        intro: "Các tệp đã tạo nằm trong thư mục output của bạn.",
        items: [
          {
            title: "Nghe lại ngay trong app",
            body: "Phát lại bất kỳ lần tạo nào từ mục History — cả tệp WAV và MP3, kể cả tệp cũ chưa có thông tin chi tiết.",
          },
          {
            title: "Đổi tên, sao chép đường dẫn, xóa",
            body: "Đổi tên lần tạo mà vẫn giữ phần mở rộng và metadata, sao chép đường dẫn tệp trên máy, hoặc xóa sau khi xác nhận.",
          },
          {
            title: "Các lần tạo gần đây",
            body: "Workspace giữ sẵn năm lần tạo mới nhất của phiên làm việc để phát lại.",
          },
          {
            title: "Video thành phụ đề",
            body: "Dán link YouTube hoặc Facebook công khai dài tối đa 60 phút vào mục Chép lời để nhận tệp .srt có mốc thời gian, chép lời ngay trên máy bằng Whisper.",
          },
        ],
      },
      {
        label: "NHIỀU CÁCH DÙNG",
        title: "Không chỉ trong cửa sổ ứng dụng.",
        intro: "Cùng một engine, ở mọi nơi bạn làm việc.",
        items: [
          {
            title: "CLI trên terminal",
            body: "Lệnh tts tạo giọng nói và quản lý hồ sơ giọng ngay từ shell.",
          },
          {
            title: "MCP server cho agent",
            body: "Chạy engine như một MCP server; mục Settings tạo sẵn cấu hình để sao chép cho Codex CLI, Claude Code, Claude Desktop, Cursor, VS Code / GitHub Copilot và Zed.",
          },
          {
            title: "API cục bộ tùy chọn",
            body: "Khởi động REST API trên 127.0.0.1:8765 từ Settings > MCP khi script cục bộ cần. API mặc định tắt, không dùng token và dừng cùng ứng dụng.",
          },
        ],
      },
      {
        label: "VẬN HÀNH YÊN TĨNH",
        title: "Bảo trì không bất ngờ.",
        intro: "Cập nhật, phần cứng và chẩn đoán theo cách của bạn.",
        items: [
          {
            title: "Cập nhật một chạm",
            body: "Volo AI kiểm tra bản ổn định mới hơn mỗi khi mở và cứ 6 giờ một lần. Nút Cập nhật ngay tải và cài bản mới, giữ nguyên model, giọng và âm thanh của bạn; bản cài .deb hay .rpm sẽ có nút tải bộ cài mới thay vào đó.",
          },
          {
            title: "Runtime NVIDIA tùy chọn",
            body: "Bản Linux x64 chạy CPU theo mặc định. Từ Cài đặt, cài gói NVIDIA khớp phiên bản, khoảng 1,5 GB, chạy audio.cpp với CUDA; nếu kiểm tra GPU thất bại, việc tổng hợp quay về CPU.",
          },
          {
            title: "Chẩn đoán lưu cục bộ",
            body: "Các lỗi gần đây nằm trong nhật ký cục bộ có giới hạn. Chỉ khi bạn chọn, app mới xuất báo cáo đã ẩn đường dẫn thư mục home và không chứa văn bản hay âm thanh của bạn.",
          },
          {
            title: "Ngôn ngữ và chủ đề giao diện",
            body: "Chuyển giao diện giữa tiếng Anh và tiếng Việt, chọn giao diện sáng, tối hoặc theo hệ thống. Ngôn ngữ giao diện được lưu riêng với ngôn ngữ tổng hợp.",
          },
        ],
      },
    ],
    featuresOutroTitle: "Sẵn sàng khi bạn cần.",
    communityEyebrow: "CÙNG PHÁT TRIỂN VOLO AI",
    communityTitle: "Bạn muốn Volo AI có thêm tính năng gì?",
    communityBody:
      "Gửi ý tưởng, bình chọn cho đề xuất bạn muốn hoặc ủng hộ dự án bằng một Star trên GitHub.",
    communityNotice:
      "Đề xuất được đăng công khai trên GitHub. Đăng nhập để gửi ý tưởng, bình chọn hoặc Star dự án.",
    suggestFeature: "Đề xuất tính năng",
    starProject: "Star Volo AI",
    featuresOutroBody:
      "Tải Volo AI cho macOS, Windows hoặc Linux và giữ công việc giọng nói trên máy của bạn.",
    platforms: {
      macos_arm64: { name: "macOS", architecture: "Apple Silicon · ARM64" },
      windows_x64: { name: "Windows", architecture: "64-bit · x64" },
      linux_x64: { name: "Linux", architecture: "64-bit · x64" },
    },
    downloadFile: "Tải xuống",
    recommendedPlatform: "Dành cho máy này",
    noBuildYet: "Chưa có bộ cài ổn định cho hệ điều hành này.",
    missingBuild: "Bản phát hành này không có bộ cài cho hệ điều hành này.",
    unableToCheck: "Chưa thể kiểm tra bộ cài.",
    macWarning:
      "Các bản macOS hiện chưa được ký và notarize, nên Gatekeeper có thể hiển thị cảnh báo.",
    macHelpTitle: "Không mở được Volo AI trên máy Mac?",
    macTrustNotice:
      "Chỉ làm theo các bước này với bản tải từ trang GitHub Releases chính thức của Volo AI, và chỉ khi bạn tin tưởng tệp đó, đồng thời cho rằng tệp không bị chỉnh sửa.",
    openStepOne: "Thử mở Volo AI một lần, sau đó đóng cảnh báo.",
    openStepTwo:
      "Mở Cài đặt hệ thống → Quyền riêng tư & Bảo mật. Tìm thông báo về Volo AI, chọn Open Anyway (Mở dù sao), rồi xác nhận.",
    damagedTitle: "Nếu macOS báo “Volo AI bị hỏng”",
    damagedBody:
      "Xóa bản đó rồi tải lại từ trang Releases chính thức. Nếu cảnh báo vẫn còn, hãy dừng lại và liên hệ maintainer. Không dùng cách bỏ qua Gatekeeper cho cảnh báo ứng dụng bị hỏng.",
    advancedTitle: "Nâng cao: tạm tắt Gatekeeper",
    advancedReason:
      "Các bản này chưa có chữ ký Apple Developer ID và chưa được Apple notarize. Vì vậy macOS không thể xác minh chữ ký nhà phát triển hoặc trạng thái notarization của Volo AI.",
    advancedRisk:
      "Thao tác này áp dụng cho toàn hệ thống và làm giảm bảo vệ của macOS với mọi ứng dụng, không riêng Volo AI. Chỉ dùng để thử bản tải từ trang Releases chính thức, rồi bật lại Gatekeeper ngay. Lệnh này không sửa được ứng dụng bị hỏng hoặc bị chỉnh sửa.",
    advancedDisable: "Mở Terminal, chạy lệnh này, sau đó mở Volo AI:",
    advancedEnable: "Sau lần thử mở ứng dụng, bật lại Gatekeeper:",
    advancedCheck: "Xác nhận macOS báo assessments đang bật:",
    adminPassword: "macOS có thể yêu cầu mật khẩu quản trị viên.",
    appleSafetyLink: "Hướng dẫn an toàn ứng dụng của Apple",
    appleCommandLink: "Hướng dẫn lệnh Gatekeeper của Apple",
    footerText: "Phòng thu giọng nói cục bộ trên máy tính.",
    footerNote: "Dành cho macOS, Windows và Linux.",
    heroDownloadFor: "Tải cho {os}",
    heroOtherSystems: "Hệ điều hành khác",
    stats: [
      {
        "value": "Cục bộ",
        "label": "Văn bản và âm thanh ở lại trên máy bạn"
      },
      {
        "value": "2",
        "label": "Engine giọng nói: VieNeu và OmniVoice"
      },
      {
        "value": "EN · VI",
        "label": "Ngôn ngữ tạo giọng và giao diện"
      },
      {
        "value": "MIT",
        "label": "Giấy phép mã nguồn mở"
      }
    ],
    whatsNewEyebrow: "MỚI TRONG 0.4.0",
    whatsNewTitle: "Nhẹ hơn trên máy của bạn.",
    whatsNewIntro:
      "Bản 0.4.0 bỏ hẳn PyTorch. OmniVoice, Whisper và VieNeu giờ đều chạy trên engine audio.cpp đi kèm, với model Q8_0 gọn nhẹ.",
    whatsNewFigures: [
      {
        label: "RAM khi chạy OmniVoice",
        before: "7,4 GB",
        after: "1,8 GB",
        note: "Số gần đúng, đo trên máy thử Linux 4 nhân.",
      },
      {
        label: "Dung lượng tải OmniVoice",
        before: "4,5 GB",
        after: "2,2 GB",
        note: "Bản đã cài sẽ tải model mới một lần sau khi cập nhật.",
      },
      {
        label: "Gói NVIDIA cho Linux",
        before: "4,7 GB",
        after: "1,46 GB",
        note: "Giờ chạy audio.cpp với CUDA.",
      },
    ],
    whatsNewPoints: [
      {
        title: "Giải phóng RAM khi rảnh",
        body: "Chọn trong Cài đặt thời gian giữ model chưa dùng: 1, 5, 15 hoặc 30 phút, hoặc không bao giờ. Mặc định là 5 phút.",
      },
      {
        title: "Lần tạo thứ hai nhanh hơn",
        body: "VieNeu giữ model trong bộ nhớ giữa các lần tạo, nên lần sau bắt đầu sớm hơn.",
      },
      {
        title: "Chép lời tự nhận ngôn ngữ",
        body: "Khi chép lời video, app tự nhận ra ngôn ngữ đang nói.",
      },
      {
        title: "Giọng đã lưu vẫn dùng được",
        body: "Các giọng bạn lưu ở bản trước dùng tiếp như cũ.",
      },
    ],
    whatsNewNote:
      "Bản 0.4.0 đã được thử trên máy Linux, Windows và Mac ảo của GitHub, chưa thử trên Mac thật hay card NVIDIA thật.",
    whatsNewLink: "Xem ghi chú bản 0.4.0",
    showcaseEyebrow: "BÊN TRONG ỨNG DỤNG",
    showcaseTitle: "Mọi việc gói gọn trong một cửa sổ.",
    showcaseNote: "Hình minh họa giao diện ứng dụng.",
    showcaseTabsLabel: "Các màn hình của ứng dụng",
    showcaseSidebar: {
      "workspace": "KHÔNG GIAN LÀM VIỆC",
      "system": "HỆ THỐNG",
      "settings": "Cài đặt",
      "logs": "Nhật ký"
    },
    showcaseViews: [
      {
        "id": "synthesize",
        "tab": "Tổng hợp",
        "title": "Gõ chữ, chọn giọng, bấm tạo.",
        "body": "Chọn VieNeu hoặc OmniVoice, ngôn ngữ và tốc độ, nghe thử rồi xuất ra WAV hoặc MP3."
      },
      {
        "id": "transcribe",
        "tab": "Chép lời",
        "title": "Biến video thành phụ đề.",
        "body": "Dán link YouTube hoặc Facebook công khai dài tối đa 60 phút để nhận file .srt có mốc thời gian, chép lời ngay trên máy bằng Whisper."
      },
      {
        "id": "profiles",
        "tab": "Hồ sơ giọng",
        "title": "Giữ lại những giọng bạn tạo.",
        "body": "Clone giọng từ một file âm thanh hoặc mô tả giọng bằng lời, rồi dùng lại cho bất kỳ bản nào."
      },
      {
        "id": "history",
        "tab": "Lịch sử âm thanh",
        "title": "Tìm lại mọi bản đã tạo.",
        "body": "Nghe lại, đổi tên và tìm các file WAV, MP3. Chúng ở trên máy này cho đến khi bạn xóa."
      }
    ],
    mock: {
      "script": "Những công cụ yên lặng nhất thường làm được nhiều điều quan trọng.",
      "provider": "PROVIDER",
      "language": "NGÔN NGỮ",
      "languageValue": "Tiếng Việt",
      "speed": "TỐC ĐỘ",
      "voice": "GIỌNG",
      "voiceValue": "Giọng tự động",
      "generate": "Tạo giọng nói",
      "characters": "66 KÝ TỰ",
      "export": "Xuất",
      "videoLink": "LINK VIDEO",
      "transcribeAction": "Chép lời video",
      "srt": [
        [
          "00:00:01,200 --> 00:00:04,100",
          "Chào mừng các bạn quay lại kênh."
        ],
        [
          "00:00:04,300 --> 00:00:07,900",
          "Hôm nay chúng ta thử một điều mới."
        ]
      ],
      "profiles": [
        [
          "Giọng của tôi",
          "Clone"
        ],
        [
          "Giọng nữ ấm, trầm, bình tĩnh",
          "Design"
        ],
        [
          "Giọng mẫu VieNeu",
          "Preset"
        ]
      ],
      "history": [
        [
          "gioi-thieu.mp3",
          "MP3",
          "00:12"
        ],
        [
          "chuong-01.wav",
          "WAV",
          "02:48"
        ],
        [
          "ban-thu-03.wav",
          "WAV",
          "00:31"
        ]
      ]
    },
    faqEyebrow: "HỎI ĐÁP",
    faqTitle: "Những điều nên biết trước khi cài.",
    faq: [
      {
        "q": "Có cần Internet không?",
        "a": "Chỉ cần khi tải các tệp mô hình ở lần thiết lập đầu tiên, và khi dùng Chép lời để tải video bạn dán link. Sau khi thiết lập, việc tạo giọng nói chạy trên máy bạn."
      },
      {
        "q": "Dữ liệu của tôi đi đâu?",
        "a": "Văn bản, âm thanh, tệp mô hình và file đã tạo đều ở trên máy bạn. Báo cáo chẩn đoán cũng chỉ nằm trên máy, trừ khi bạn tự xuất ra."
      },
      {
        "q": "Máy nào chạy được Volo AI?",
        "a": "macOS trên Apple Silicon, Windows x64 và Linux x64. Linux dùng CPU mặc định; hỗ trợ NVIDIA CUDA là gói tải thêm tùy chọn trong Cài đặt."
      },
      {
        "q": "Nên dùng engine nào?",
        "a": "VieNeu v3 Turbo là mặc định khi cài mới. OmniVoice là gói tải thêm tùy chọn, nên dùng trên Apple Silicon có từ 16 GB RAM, hoặc GPU NVIDIA có từ 8 GB VRAM."
      },
      {
        "q": "Cập nhật như thế nào?",
        "a": "Khi có bản mới, nút Cập nhật ngay trong ứng dụng sẽ tải và cài bản đó, giữ nguyên mô hình, giọng và âm thanh của bạn. Chạy lại lệnh cài nhanh cũng sẽ cập nhật Volo AI."
      },
      {
        "q": "Công cụ khác có dùng Volo AI được không?",
        "a": "Được. Volo AI có CLI, máy chủ MCP cho trợ lý AI, và REST API tùy chọn trên 127.0.0.1, chỉ bật khi bạn mở từ Cài đặt."
      },
      {
        "q": "Volo AI có phải mã nguồn mở không?",
        "a": "Có, theo giấy phép MIT. Mã nguồn và mọi bộ cài đều ở trên GitHub."
      }
    ],
    ctaTitle: "Sẵn sàng nghe bản đầu tiên?",
    ctaBody: "Tải Volo AI cho macOS, Windows hoặc Linux. Lần thiết lập đầu sẽ tải mô hình, sau đó mọi thứ chạy trên máy bạn.",
    skipLink: "Chuyển đến nội dung chính",
    platformCount: "hệ điều hành",
    needDifferentBuild: "Không tìm thấy bản phù hợp?",
    quickInstallLabel: "CÀI NHANH",
    quickInstallTitle: "Hoặc cài bằng một lệnh.",
    quickInstallBody:
      "Script tải bản phát hành mới nhất trên GitHub, kiểm tra SHA-256 rồi cài Volo AI, không bị Gatekeeper hỏi trên macOS. Chạy lại đúng lệnh này để cập nhật.",
    quickInstallUnix: "macOS hoặc Linux · Terminal",
    quickInstallWindows: "Windows · PowerShell",
    copyCommand: "Chép",
    copiedCommand: "Đã chép",
    macInstallTip:
      "Mẹo: lệnh cài nhanh ở bên dưới cài Volo AI trên macOS mà không gặp cảnh báo Gatekeeper này.",
    supportProject: "Ủng hộ trên Ko-fi",
    openSource: "Mã nguồn mở theo giấy phép MIT.",
  },
} as const;

export type Locale = keyof typeof copy;

export function isLocale(value: string): value is Locale {
  return value === "en" || value === "vi";
}
