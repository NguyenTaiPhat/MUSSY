"use client";

import { create } from "zustand";

export type SupportedLanguage = "vi" | "en";

interface LanguageState {
  language: SupportedLanguage;
  hydrated: boolean;
  hydrateLanguage: () => void;
  setLanguage: (lang: SupportedLanguage) => void;
  toggleLanguage: () => void;
}

const STORAGE_KEY = "mussy_user_language";

function getInitialLanguage(): SupportedLanguage {
  if (process.env.NODE_ENV === "test") return "en";
  return "vi";
}

export const useLanguageStore = create<LanguageState>((set, get) => ({
  language: getInitialLanguage(),
  hydrated: false,
  hydrateLanguage: () => {
    if (get().hydrated || typeof window === "undefined") return;
    if (process.env.NODE_ENV === "test") {
      set({ hydrated: true });
      return;
    }
    let next: SupportedLanguage = "vi";
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "vi" || saved === "en") {
        next = saved;
      }
    } catch {
      // Ignore localStorage access errors
    }
    set({ language: next, hydrated: true });
  },
  setLanguage: (language) => {
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore
    }
    set({ language, hydrated: true });
  },
  toggleLanguage: () => {
    const next: SupportedLanguage = get().language === "vi" ? "en" : "vi";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore
    }
    set({ language: next, hydrated: true });
  },
}));

export const TRANSLATIONS = {
  vi: {
    // Nav & Shell
    home: "Trang chủ",
    search: "Tìm kiếm",
    explore: "Khám phá",
    library: "Thư viện của bạn",
    libraryShort: "Thư viện",
    likedSongs: "Bài hát đã thích",
    profile: "Hồ sơ",
    addLink: "Dán link nhạc",
    createPlaylist: "Tạo danh sách phát",
    playlists: "Danh sách phát",
    discover: "Khám phá",
    tools: "Công cụ",

    // TopBar
    searchPlaceholder: "Tìm bài hát, ca sĩ, album...",
    signIn: "Đăng nhập",
    admin: "Quản trị",

    // Home
    listenNow: "Nghe ngay",
    homeSubtitleVi:
      "Khám phá các ca sĩ và bài hát Việt Nam thịnh hành, hoặc dán link nhạc YouTube.",
    homeSubtitleEn:
      "Khám phá nhạc thịnh hành quốc tế, hoặc dán link nhạc YouTube.",
    filterAll: "Tất cả",
    filterTrending: "Thịnh hành",
    filterArtists: "Nghệ sĩ",
    vietnameseArtists: "Nghệ sĩ Việt Nam nổi bật",
    vietnameseHits: "Bài hát Việt thịnh hành",
    globalHits: "Top Hits quốc tế",
    globalArtists: "Nghệ sĩ quốc tế nổi bật",
    recentlyPlayed: "Đã nghe gần đây",
    addedByYou: "Đã thêm bởi bạn",
    trendingTracks: "Bài hát thịnh hành",
    trendingSubtitleVi:
      "Bản hit thịnh hành với âm thanh đầy đủ & lời bài hát đồng bộ",
    trendingSubtitleEn:
      "Bản hit thịnh hành với âm thanh đầy đủ & lời bài hát đồng bộ",
    playAll: "Phát tất cả",
    shuffleAll: "Phát ngẫu nhiên",
    showAll: "Xem tất cả",
    manageLinks: "Quản lý link",
    genresAndMoods: "Thể loại & tâm trạng",

    // Explore
    exploreSubtitle: "Thể loại thịnh hành, tâm trạng và bảng xếp hạng nổi bật",
    trendingHits: "Bảng xếp hạng thịnh hành",
    searchAll: "Tìm tất cả",
    featuredHits: "Bài hát nổi bật",
    trendingUnavailable: "Nguồn thịnh hành tạm thời gián đoạn",
    trendingUnavailableDesc:
      "Khám phá các bài hát bên dưới hoặc tìm kiếm ngay.",

    // Search
    searchSubtitle:
      "Tìm kiếm tức thì bài hát, ca sĩ, album từ YouTube và danh sách đã lưu",
    searchInputPlaceholder: "Bạn muốn nghe gì hôm nay?",
    searchButton: "Tìm kiếm",
    searchCategoryAll: "Tất cả",
    searchCategoryTracks: "Bài hát",
    searchCategoryArtists: "Nghệ sĩ",
    searchCategoryAlbums: "Album",
    searchCategoryPlaylists: "Danh sách phát",
    topResult: "Kết quả hàng đầu",
    songs: "Bài hát",
    artists: "Nghệ sĩ",
    albums: "Album & Bản phát hành",
    recentSearches: "Tìm kiếm gần đây",
    clearHistory: "Xóa lịch sử",
    noResults: "Không tìm thấy kết quả phù hợp",
    searchError: "Lỗi tìm kiếm",
    noTracksFound: "Không tìm thấy bài hát nào",
    noTracksFoundDesc:
      "Thử từ khóa khác hoặc dán trực tiếp link YouTube để phát ngay.",
    pasteYoutubeInstead: "Dán link YouTube hoặc âm thanh",
    missingTrackBanner:
      "Không tìm thấy bài hát bạn cần hoặc muốn nghe bản cụ thể từ YouTube?",
    pasteYoutubeNow: "Dán link YouTube ngay",
    doubleClickToPlay: "Nhấn đúp hoặc bấm nút phát để nghe",
    verifiedArtist: "Nghệ sĩ xác minh",
    viewArtistPage: "Xem trang ca sĩ →",
    artistLabel: "Nghệ sĩ",
    songsCountLabel: "bài",
    songsFullUnit: "bài hát",
    singleLabel: "Đĩa đơn",
    albumLabel: "Album",
    noPlaylistsMatch: "Chưa có danh sách phát phù hợp",
    noPlaylistsMatchDesc: "Bạn có thể tạo danh sách phát mới từ trang Thư viện.",
    allMatchingReleases: "Tất cả kết quả liên quan",
    browseAll: "Khám phá thể loại",

    // Artist Page
    back: "Quay lại",
    backToSearch: "Quay lại tìm kiếm",
    artistNotFound: "Không tìm thấy ca sĩ",
    artistNotFoundDesc: "Không thể tải thông tin ca sĩ từ danh mục.",
    artistLoadErrorFallback: "Không tìm thấy thông tin ca sĩ / nhạc sĩ này.",
    artistLoadNetworkError: "Lỗi mạng khi tải dữ liệu ca sĩ.",
    retry: "Thử lại",
    tracksInCatalog: "bài hát trong danh mục",
    fullTracksLabel: "bài hát đầy đủ",
    saveAllPrefix: "Lưu tất cả",
    saveAllSuffix: "bài) vào thư viện",
    following: "Đang theo dõi",
    follow: "Theo dõi",
    allSongsAndSingles: "Toàn bộ bài hát & Đĩa đơn",
    fullTracksShort: "bài hát full",
    noSongsYet: "Chưa có bài hát",
    noSongsDesc: "Không tìm thấy bài hát nào trong đĩa nhạc của ca sĩ này.",
    aboutArtist: "Về",
    artistCredit: "Nghệ sĩ thực hiện",
    artistBioFallback:
      "Thông tin và danh sách phát của nghệ sĩ sẽ được cập nhật liên tục.",
    releaseLabel: "Album / Phát hành",
    playTrackFromStart: "Phát lại từ đầu",

    // Library & Liked
    libraryTitle: "Thư viện của bạn",
    librarySubtitle:
      "Link nhạc đã thêm, bài hát đã thích, danh sách phát và lịch sử nghe",
    addFromLink: "Dán link nhạc",
    newPlaylist: "Danh sách mới",
    playlistNamePlaceholder: "Tên danh sách phát (vd: Chill Đêm Khuya)",
    create: "Tạo",
    cancel: "Hủy",
    tabAllTracks: "Tất cả bài hát",
    tabAddedLinks: "Link đã thêm",
    tabLiked: "Đã thích",
    tabPlaylists: "Danh sách phát",
    tabArtists: "Nghệ sĩ",
    tabAlbums: "Album",
    tabRecent: "Nghe gần đây",
    filterPlaceholder: "Lọc...",
    sortPrefix: "Sắp xếp",
    sortRecent: "Gần đây",
    sortName: "Tên bài",
    noPlaylistsYet: "Chưa có danh sách phát nào",
    noPlaylistsYetDesc:
      "Tạo danh sách phát phía trên để sắp xếp bài hát và link đã thêm.",
    play: "Phát",
    noFollowedArtists: "Chưa theo dõi nghệ sĩ nào",
    noFollowedArtistsDesc:
      "Tìm kiếm nghệ sĩ hoặc bấm 'Theo dõi' trên trang của họ để thêm vào danh sách.",
    followedArtistBadge: "Nghệ sĩ đã theo dõi",
    noSavedAlbumsYet: "Chưa lưu album nào",
    noSavedAlbumsDesc:
      "Mở trang album bất kỳ và bấm 'Lưu hết album' để thêm toàn bộ bài hát vào thư viện.",
    saveAlbum: "Lưu hết album",
    savedAlbum: "Đã lưu album",
    saveAsPlaylist: "Lưu thành playlist",
    viewPage: "Xem trang",
    unfollow: "Bỏ theo dõi",
    noAddedLinksYet: "Chưa có link nhạc nào được thêm",
    libraryEmpty: "Thư viện của bạn đang trống",
    libraryEmptyDesc:
      "Dùng 'Dán link nhạc' để thêm YouTube hoặc bấm tim vào bài hát yêu thích.",
    collection: "Bộ sưu tập",
    shuffle: "Ngẫu nhiên",
    noLikedTracksYet: "Chưa có bài hát đã thích nào",
    noLikedTracksDesc:
      "Bấm biểu tượng trái tim ở bất kỳ bài hát nào khi tìm kiếm hoặc đang nghe.",
    searchTracks: "Tìm bài hát",

    // Import Modal
    importModalTitle: "Thêm nhạc bằng đường dẫn",
    importModalSubtitle:
      "YouTube, YouTube Music, Audius, Archive.org hoặc link .mp3/.wav/.m4a",
    musicUrlLabel: "Đường dẫn nhạc / Link hoặc ID YouTube",
    musicUrlPlaceholder:
      "https://www.youtube.com/watch?v=... hoặc mã video (vd: cv8vJR8mwZQ)",
    customTitleLabel: "Tên bài hát (tùy chọn)",
    artistOptionalLabel: "Nghệ sĩ (tùy chọn)",
    autoDetectedIfBlank: "Tự nhận diện nếu để trống",
    pasteUrlFirst: "Hãy dán đường dẫn nhạc trước.",
    couldNotImportLink: "Không thể nhập bài hát từ đường dẫn này.",
    networkErrorValidatingLink: "Lỗi mạng khi kiểm tra đường dẫn.",
    saveToLibrary: "Lưu vào thư viện",
    resolving: "Đang xử lý...",
    addAndPlay: "Thêm & Phát ngay",

    // Player & Panel & Lyrics & Queue
    nowPlaying: "Đang phát",
    playingFromQueue: "Đang phát từ danh sách",
    noActiveTrack: "Chưa có bài hát nào",
    noActiveTrackDesc:
      "Thông tin bài hát và nghệ sĩ sẽ hiển thị ở đây khi bắt đầu phát.",
    chooseTrackToBegin: "Chọn một bài hát để bắt đầu phát",
    readyForPlayback: "Sẵn sàng phát nhạc",
    selectTrackToListen: "Chọn một bài hát để bắt đầu nghe",
    reconnectingStream: "Đang kết nối lại...",
    openExpandedView: "Mở trình phát lớn",
    lyrics: "Lời bài hát",
    queue: "Danh sách chờ",
    artistTab: "Nghệ sĩ",
    hideVideo: "Ẩn video",
    showVideo: "Hiện video",
    hideVideoNotice: "Ẩn video (nhạc vẫn tiếp tục chạy)",
    crossfade: "Chồng âm",
    sleepTimer: "Hẹn giờ tắt",
    sleepOff: "Tắt",
    sleepEndOfTrack: "Hết bài này",
    sleepMinUnit: "phút",
    handoffPulling: "Sắp kéo sang",
    youtubePausedResume: "YouTube đang tạm dừng — Tiếp tục phát",

    // Lyrics
    noSyncedLyrics: "Chưa có lời bài hát đồng bộ",
    noSyncedLyricsEmptyDesc:
      "Chọn bài hát để xem lời bài hát hoặc tự dán lời.",
    noSyncedLyricsNotFoundDesc:
      "Dùng 'Tìm lời' để dò lại tên bài/ca sĩ hoặc tự dán lời bài hát.",
    adjustOffset: "Chỉnh lệch:",
    offsetSlower: "Lời chạy chậm hơn (-0.5s)",
    offsetFaster: "Lời chạy nhanh hơn (+0.5s)",
    offsetReset: "Khôi phục gốc (0.0s)",
    matchLyrics: "Tìm lời",
    editPasted: "Sửa lời đã dán",
    pasteLyrics: "Dán lời",
    songTitlePlaceholder: "Tên bài hát",
    artistNamePlaceholder: "Tên ca sĩ",
    retryLookup: "Tìm lại lời",
    pasteLyricsPlaceholder: "Dán lời thường hoặc lời có mốc giờ [00:12.00]...",
    clearCustom: "Xóa lời tự nhập",
    saveLyrics: "Lưu lời bài hát",
    customUserLyrics: "Lời bài hát do bạn tự thêm",
    karaokeMode: "Karaoke",
    karaokeWordExact: "Khớp từng chữ",
    karaokeWordEstimated: "Chạy chữ mượt",
    instrumentalTrack: "Bản nhạc không lời",
    instrumentalTrackDesc: "Bản thu này là nhạc hòa tấu không lời.",

    // Queue
    queueSearchPlaceholder: "Tìm bài hát để thêm",
    searchResults: "Kết quả tìm kiếm",
    noMatchingQueueTracks:
      "Không tìm thấy bài hát phù hợp",
    playNext: "Phát tiếp theo",
    queuedNext: "Đã xếp tiếp",
    addToQueue: "Thêm vào hàng đợi",
    addedToQueue: "Đã thêm",
    queueEmpty: "Danh sách chờ trống",
    queueEmptyDesc: "Tìm kiếm bài hát phía trên để thêm vào danh sách chờ.",
    trackInQueueSingular: "bài trong hàng đợi",
    tracksInQueuePlural: "bài trong hàng đợi",
    clear: "Xóa hết",

    // TrackRow actions
    like: "Yêu thích",
    unlike: "Bỏ thích",
    openLyrics: "Mở lời bài hát",

    // Settings
    settings: "Cài đặt",
    settingsSubtitle:
      "Ngôn ngữ hiển thị, giao diện, chuyển bài đè âm và tùy chọn phát nhạc",
    settingsAccount: "Cài đặt tài khoản",
    settingsAccountSubtitle: "Bảo mật, tùy chọn phát nhạc và quản lý phiên",
    editProfile: "Sửa hồ sơ",
    profileSettingsTitle: "Cài đặt hồ sơ",
    profileSettingsSubtitle: "Tên hiển thị, tên người dùng và ảnh đại diện",
    accountAndPlayback: "Tài khoản & phát nhạc",
    signInToManageAccount: "Đăng nhập để quản lý cài đặt tài khoản",
    signInToManageAccountDesc:
      "Quản lý mật khẩu, thời gian chồng âm (crossfade) và phiên đăng nhập.",
    signInToManageProfile: "Đăng nhập để quản lý hồ sơ",
    signInToManageProfileDesc:
      "Tên hiển thị, username và ảnh đại diện được đồng bộ trên mọi thiết bị.",
    roleLabel: "Vai trò",
    verified: "Đã xác minh",
    verificationPending: "Chờ xác minh",
    signOut: "Đăng xuất",
    displayLanguage: "Ngôn ngữ hiển thị",
    displayLanguageDesc:
      "Chọn ngôn ngữ hiển thị trên giao diện và gợi ý nhạc",
    vietnamese: "Tiếng Việt (Gợi ý nhạc Việt)",
    english: "English (Global music)",
    playbackPreferences: "Tùy chọn phát nhạc",
    themeLabel: "Giao diện",
    themeDesc: "Đồng bộ giao diện sáng / tối giữa các thiết bị",
    dark: "Tối",
    light: "Sáng",
    crossfadeDuration: "Thời gian chuyển bài đè âm (Crossfade)",
    crossfadeDesc: "Hòa trộn mượt mà giữa hai bài hát nối tiếp (0–12s)",
    gaplessPlayback: "Phát liên tục không ngắt quãng",
    autoplaySimilar: "Tự động phát bài tương tự",
    changePassword: "Đổi mật khẩu",
    min8Chars: "Tối thiểu 8 ký tự",
    updating: "Đang cập nhật...",
    updatePassword: "Cập nhật mật khẩu",
    uploadAvatar: "Đổi ảnh đại diện",
    uploading: "Đang tải lên...",
    displayName: "Tên hiển thị",
    username: "Tên người dùng",
    bio: "Tiểu sử",
    saveProfile: "Lưu hồ sơ",
    saving: "Đang lưu...",
  },
  en: {
    // Nav & Shell
    home: "Home",
    search: "Search",
    explore: "Explore",
    library: "Your library",
    libraryShort: "Library",
    likedSongs: "Liked songs",
    profile: "Profile",
    addLink: "Add link",
    createPlaylist: "Create playlist",
    playlists: "Playlists",
    discover: "Discover",
    tools: "Tools",

    // TopBar
    searchPlaceholder: "Search tracks, artists, albums",
    signIn: "Sign in",
    admin: "Admin",

    // Home
    listenNow: "Listen now",
    homeSubtitleVi:
      "Discover popular Vietnamese artists and trending tracks, or paste any YouTube link.",
    homeSubtitleEn:
      "Discover trending music, top global tracks, or paste any YouTube link.",
    filterAll: "All",
    filterTrending: "Trending",
    filterArtists: "Artists",
    vietnameseArtists: "Featured Vietnamese Artists",
    vietnameseHits: "Trending Vietnamese Hits",
    globalHits: "Global Trending Hits",
    globalArtists: "Featured Global Artists",
    recentlyPlayed: "Recently played",
    addedByYou: "Added by you",
    trendingTracks: "Trending tracks",
    trendingSubtitleVi:
      "Trending full releases with synchronized lyrics & seamless audio",
    trendingSubtitleEn:
      "Trending full releases with synchronized lyrics & seamless audio",
    playAll: "Play all",
    shuffleAll: "Shuffle all",
    showAll: "Show all",
    manageLinks: "Manage links",
    genresAndMoods: "Moods & genres",

    // Explore
    exploreSubtitle:
      "Trending independent streams, genres, and featured releases",
    trendingHits: "Trending hits",
    searchAll: "Search all",
    featuredHits: "Featured hits",
    trendingUnavailable: "Trending feed temporarily unavailable",
    trendingUnavailableDesc:
      "Browse tracks below or search songs immediately.",

    // Search
    searchSubtitle:
      "Real-time search across YouTube Music and your saved tracks",
    searchInputPlaceholder: "What do you want to listen to?",
    searchButton: "Search",
    searchCategoryAll: "All",
    searchCategoryTracks: "Songs",
    searchCategoryArtists: "Artists",
    searchCategoryAlbums: "Albums",
    searchCategoryPlaylists: "Playlists",
    topResult: "Top result",
    songs: "Songs",
    artists: "Artists",
    albums: "Albums & Releases",
    recentSearches: "Recent searches",
    clearHistory: "Clear history",
    noResults: "No results found",
    searchError: "Search error",
    noTracksFound: "No tracks found",
    noTracksFoundDesc:
      "Try another keyword or paste a direct YouTube / audio link.",
    pasteYoutubeInstead: "Paste YouTube or audio URL instead",
    missingTrackBanner:
      "Can't find the exact track or want to play a specific YouTube version?",
    pasteYoutubeNow: "Paste YouTube link",
    doubleClickToPlay: "Double-click or press play to listen",
    verifiedArtist: "Verified artist",
    viewArtistPage: "View artist page →",
    artistLabel: "Artist",
    songsCountLabel: "tracks",
    songsFullUnit: "tracks",
    singleLabel: "Single",
    albumLabel: "Album",
    noPlaylistsMatch: "No matching playlists",
    noPlaylistsMatchDesc:
      "You can create a new playlist from Your library.",
    allMatchingReleases: "All matching releases",
    browseAll: "Browse all",

    // Artist Page
    back: "Back",
    backToSearch: "Back to search",
    artistNotFound: "Artist not found",
    artistNotFoundDesc: "Could not load artist information from catalog.",
    artistLoadErrorFallback: "Could not find this artist or musician.",
    artistLoadNetworkError: "Network error loading artist profile.",
    retry: "Retry",
    tracksInCatalog: "tracks in catalog",
    fullTracksLabel: "full tracks",
    saveAllPrefix: "Save all",
    saveAllSuffix: "tracks) to library",
    following: "Following",
    follow: "Follow",
    allSongsAndSingles: "All songs & Singles",
    fullTracksShort: "full tracks",
    noSongsYet: "No songs yet",
    noSongsDesc: "No tracks found in this artist's discography.",
    aboutArtist: "About",
    artistCredit: "Artist credit",
    artistBioFallback:
      "Artist information and discography are kept continuously updated.",
    releaseLabel: "Release",
    playTrackFromStart: "Play track from start",

    // Library & Liked
    libraryTitle: "Your library",
    librarySubtitle:
      "Added music links, liked tracks, custom playlists, and listening history",
    addFromLink: "Add from link",
    newPlaylist: "New playlist",
    playlistNamePlaceholder: "Playlist name (e.g. Late Night Chill)",
    create: "Create",
    cancel: "Cancel",
    tabAllTracks: "All tracks",
    tabAddedLinks: "Added links",
    tabLiked: "Liked",
    tabPlaylists: "Playlists",
    tabArtists: "Artists",
    tabAlbums: "Albums",
    tabRecent: "Recently played",
    filterPlaceholder: "Filter...",
    sortPrefix: "Sort",
    sortRecent: "Recent",
    sortName: "Name",
    noPlaylistsYet: "No playlists yet",
    noPlaylistsYetDesc:
      "Create a playlist above to organize your tracks and imported links.",
    play: "Play",
    noFollowedArtists: "No followed artists yet",
    noFollowedArtistsDesc:
      "Search for artists or click Follow on their page to add them here.",
    followedArtistBadge: "Followed artist",
    noSavedAlbumsYet: "No saved albums yet",
    noSavedAlbumsDesc:
      "Open any album page and click 'Save whole album' to store the full release in your library.",
    saveAlbum: "Save whole album",
    savedAlbum: "Album saved",
    saveAsPlaylist: "Save as playlist",
    viewPage: "View page",
    unfollow: "Unfollow",
    noAddedLinksYet: "No added music links yet",
    libraryEmpty: "Your library collection is empty",
    libraryEmptyDesc:
      "Use 'Add from link' to paste YouTube / audio URLs, or like songs while listening.",
    collection: "Collection",
    shuffle: "Shuffle",
    noLikedTracksYet: "No liked tracks yet",
    noLikedTracksDesc:
      "Tap the heart icon on any song while searching, browsing, or listening.",
    searchTracks: "Search tracks",

    // Import Modal
    importModalTitle: "Add music by link",
    importModalSubtitle:
      "YouTube, YouTube Music, Audius, Archive.org, or direct .mp3/.wav/.m4a URL",
    musicUrlLabel: "Music URL / YouTube link or ID",
    musicUrlPlaceholder:
      "https://www.youtube.com/watch?v=... or video ID (e.g. cv8vJR8mwZQ)",
    customTitleLabel: "Custom title (optional)",
    artistOptionalLabel: "Artist (optional)",
    autoDetectedIfBlank: "Auto-detected if blank",
    pasteUrlFirst: "Paste a music URL first.",
    couldNotImportLink: "Could not import track from that link.",
    networkErrorValidatingLink: "Network error validating link.",
    saveToLibrary: "Save to library",
    resolving: "Resolving...",
    addAndPlay: "Add & Play",

    // Player & Panel & Lyrics & Queue
    nowPlaying: "Now playing",
    playingFromQueue: "Playing from playlist",
    noActiveTrack: "No active track",
    noActiveTrackDesc:
      "Playback details and artist credits appear here when audio starts.",
    chooseTrackToBegin: "Choose a track to begin playback",
    readyForPlayback: "Ready for playback",
    selectTrackToListen: "Select a track to start listening",
    reconnectingStream: "Reconnecting stream...",
    openExpandedView: "Open expanded view",
    lyrics: "Lyrics",
    queue: "Queue",
    artistTab: "Artist",
    hideVideo: "Hide video",
    showVideo: "Show video",
    hideVideoNotice: "Hide video viewport (keeps playing audio)",
    crossfade: "Crossfade",
    sleepTimer: "Sleep timer",
    sleepOff: "Off",
    sleepEndOfTrack: "End of track",
    sleepMinUnit: "min",
    handoffPulling: "Pulling up next",
    youtubePausedResume: "YouTube paused — Resume video",

    // Lyrics
    noSyncedLyrics: "No synchronized lyrics",
    noSyncedLyricsEmptyDesc:
      "Select a track with LRC or plain lyrics to follow along.",
    noSyncedLyricsNotFoundDesc:
      "Use 'Match lyrics' to refine title/artist across LRCLIB & Lyrics.ovh, or paste lyrics directly.",
    adjustOffset: "Sync offset:",
    offsetSlower: "Delay lyrics (-0.5s)",
    offsetFaster: "Advance lyrics (+0.5s)",
    offsetReset: "Reset offset (0.0s)",
    matchLyrics: "Match lyrics",
    editPasted: "Edit pasted",
    pasteLyrics: "Paste lyrics",
    songTitlePlaceholder: "Song title",
    artistNamePlaceholder: "Artist name",
    retryLookup: "Retry lookup",
    pasteLyricsPlaceholder: "Paste plain lyrics or [00:12.00] LRC lines...",
    clearCustom: "Clear custom",
    saveLyrics: "Save lyrics",
    customUserLyrics: "Custom user lyrics",
    karaokeMode: "Karaoke",
    karaokeWordExact: "Word-synced",
    karaokeWordEstimated: "Smooth sweep",
    instrumentalTrack: "Instrumental track",
    instrumentalTrackDesc: "This recording is marked as instrumental.",

    // Queue
    queueSearchPlaceholder: "Find a track to add",
    searchResults: "Search results",
    noMatchingQueueTracks: "No matching tracks found",
    playNext: "Play next",
    queuedNext: "Queued next",
    addToQueue: "Add to queue",
    addedToQueue: "Added",
    queueEmpty: "Queue is empty",
    queueEmptyDesc: "Search tracks above to add them to your queue.",
    trackInQueueSingular: "track in queue",
    tracksInQueuePlural: "tracks in queue",
    clear: "Clear",

    // TrackRow actions
    like: "Like",
    unlike: "Unlike",
    openLyrics: "Open lyrics",

    // Settings
    settings: "Settings",
    settingsSubtitle:
      "Display language, appearance, crossfade playback, and optional account sync",
    settingsAccount: "Account settings",
    settingsAccountSubtitle:
      "Security, playback behavior, and session management",
    editProfile: "Edit profile",
    profileSettingsTitle: "Profile settings",
    profileSettingsSubtitle: "Display name, username, and avatar",
    accountAndPlayback: "Account & playback",
    signInToManageAccount: "Sign in to manage account settings",
    signInToManageAccountDesc:
      "Control your password, crossfade playback preferences, and session.",
    signInToManageProfile: "Sign in to manage your profile",
    signInToManageProfileDesc:
      "Your display name, unique handle, and avatar sync across all sessions.",
    roleLabel: "Role",
    verified: "Verified",
    verificationPending: "Verification pending",
    signOut: "Sign out",
    displayLanguage: "Display Language",
    displayLanguageDesc:
      "Choose interface language and tailored recommendations",
    vietnamese: "Tiếng Việt (Vietnamese picks)",
    english: "English (Global music)",
    playbackPreferences: "Playback preferences",
    themeLabel: "Theme",
    themeDesc: "Sync interface appearance across devices",
    dark: "Dark",
    light: "Light",
    crossfadeDuration: "Crossfade duration",
    crossfadeDesc: "Blend between consecutive tracks (0–12s)",
    gaplessPlayback: "Gapless playback",
    autoplaySimilar: "Autoplay similar tracks",
    changePassword: "Change password",
    min8Chars: "Minimum 8 characters",
    updating: "Updating...",
    updatePassword: "Update password",
    uploadAvatar: "Upload avatar",
    uploading: "Uploading...",
    displayName: "Display name",
    username: "Username",
    bio: "Bio",
    saveProfile: "Save profile",
    saving: "Saving...",
  },
} as const;

export function useTranslation() {
  const language = useLanguageStore((s) => s.language);
  const setLanguage = useLanguageStore((s) => s.setLanguage);
  const toggleLanguage = useLanguageStore((s) => s.toggleLanguage);
  const t = TRANSLATIONS[language];

  return { language, setLanguage, toggleLanguage, t };
}
