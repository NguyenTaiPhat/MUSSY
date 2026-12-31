package com.nguyentaiphat.mussy.core.ytmusic

import com.nguyentaiphat.mussy.core.model.AudioSourceType
import com.nguyentaiphat.mussy.core.model.GenreItem
import com.nguyentaiphat.mussy.core.model.Track
import com.nguyentaiphat.mussy.core.model.YtmHomeSection

data class FeaturedArtistItem(
    val name: String,
    val subtitle: String,
    val avatarUrl: String,
    val browseId: String,
    val isVietnamese: Boolean,
)

object CuratedFallbackCatalog {
    val seedGenres: List<GenreItem> = listOf(
        GenreItem(
            id = "33333333-3333-4333-8333-333333333301",
            slug = "ambient",
            name = "Nhạc Thư Giãn",
            tagline = "Không gian tĩnh lặng",
            searchQuery = "nhạc chill thư giãn nhẹ nhàng",
            gradientStartHex = 0xFFFF6B3D,
            gradientMidHex = 0xFFE64A19,
            gradientEndHex = 0xFF87260B,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/CBcqwup1xTS5NjPhRrXvVqPylTxomL_OAIZbxqbadJRDDyrzoBhy1GCq-CKfT-0aL28xVfyS0DNHmgnn=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/SgwPoCoMGIVl7b_9Vs221MfFFqwus5Ix2obBSTlf4QbehERfVwfmQeO4kQxhCXPTB5V3f15dedAhXxYy=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/OORftKEC_ridaekY4y9ZWwE3utFkkMD48s9vpHImsob6t65AeIhxirTHmhpi6MEdyi5sfDuuMqI0XRI0ag=w544-h544-l90-rj",
            ),
            sortOrder = 1,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333302",
            slug = "lofi",
            name = "Lo-Fi Chill",
            tagline = "Thư giãn nhẹ nhàng",
            searchQuery = "nhạc lofi chill việt nam",
            gradientStartHex = 0xFFF59E0B,
            gradientMidHex = 0xFFD97706,
            gradientEndHex = 0xFF78350F,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/Sz8X-Ezj4CRBKQT_O-sYUh555rKVwbiXSC-2cRGDKNBLoubmamHPe5RpYCfbkuaNaysPhdI2nFMrzzIH=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/BWWPHwXfVgu04ps_1LcrhywXxNj9CrC9CQXiF7HvHnc1hTNj7BuKQ21CHgZPw2vPdIH-bEbBYb6fTISnUw=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/jlda5BlJrebhzFL6gjoB2fXhffY74xCcKFwcWChSJ_h8t41j3uR1qaXvaLqMv3MemIzbAngmcw-G9Ziq=w544-h544-l90-rj",
            ),
            sortOrder = 2,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333303",
            slug = "synthwave",
            name = "Indie & V-Pop",
            tagline = "Giai điệu trẻ trung",
            searchQuery = "nhạc indie việt nam hay nhất",
            gradientStartHex = 0xFFEC4899,
            gradientMidHex = 0xFF9333EA,
            gradientEndHex = 0xFF4C1D95,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/SgwPoCoMGIVl7b_9Vs221MfFFqwus5Ix2obBSTlf4QbehERfVwfmQeO4kQxhCXPTB5V3f15dedAhXxYy=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/wnhSwf3pm3Bz5w4HAT-KELF7JBC92oLFgjAl4KTQO4ze46D1DGZqYgTv-UW6QuEmmeE8uBFR-EyMiP8=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/FVMMVEPKZ0e7jBZG76mu_hNoqZJy-cdRukdE0rb54tNoHZhsgx-AyyG9iw5wxzEpyZZ3L_uCIFm8DVws=w544-h544-l90-rj",
            ),
            sortOrder = 3,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333304",
            slug = "electronic",
            name = "EDM & Remix",
            tagline = "Nhịp điệu sôi động",
            searchQuery = "nhạc edm remix việt nam",
            gradientStartHex = 0xFF3B82F6,
            gradientMidHex = 0xFF2563EB,
            gradientEndHex = 0xFF1E1B4B,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/91vZ0OEBrvIC1aVs6VvVMZ_atFZGPe2-WWgn7JQxdF5HXy9unzWFF_foMGjb7rpSbS8FOsQgGH-VNYQ=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/KBIqnRPfgFdkPTL-jf3a3tYThe5oLEVrgSfpuu-QEiKYTMOKUyqe9BqC4qM4MeqEN32hDQqzn_pLkZWP=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/R_cjQK3wwLPEzri1jerx-79zgzGocoKvwGU3NMONaTsaMM0Idd641pfB8r5jgfpn6I8JAoFtf9RBIcI=w544-h544-l90-rj",
            ),
            sortOrder = 4,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333305",
            slug = "instrumental",
            name = "Nhạc Không Lời",
            tagline = "Piano & hòa tấu",
            searchQuery = "nhạc không lời piano thư giãn",
            gradientStartHex = 0xFF10B981,
            gradientMidHex = 0xFF0D9488,
            gradientEndHex = 0xFF115E59,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/KBIqnRPfgFdkPTL-jf3a3tYThe5oLEVrgSfpuu-QEiKYTMOKUyqe9BqC4qM4MeqEN32hDQqzn_pLkZWP=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/mXJjWX4E6Gpr03CUYl18PdVXlczmoL2Tm-LEBGafIr_8smlHnl8AHniJu0_7Y80e-aeloJxcryQQx0ZJ=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/RFK4wHeGqwI3DndbARbRJB21IC0TcmqnrlyjxYK7T-nC8wlIVbfxNaCIFKNvSpchDKmYyVLe1RN36w=w544-h544-l90-rj",
            ),
            sortOrder = 5,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333306",
            slug = "focus",
            name = "Tập Trung",
            tagline = "Học bài & làm việc",
            searchQuery = "nhạc tập trung học bài lofi",
            gradientStartHex = 0xFF06B6D4,
            gradientMidHex = 0xFF0284C7,
            gradientEndHex = 0xFF0C4A6E,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/jlda5BlJrebhzFL6gjoB2fXhffY74xCcKFwcWChSJ_h8t41j3uR1qaXvaLqMv3MemIzbAngmcw-G9Ziq=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/bTWlZSenrOAYgH4r6NAzyDraWQR_wLl3OuRexJ_8h3NZUVHEilRSzUmKNa9YMOFSVcF0YtOuzKdXrt2UHg=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/OhxDTHQOQzSrcdgH9hzqzp1v22GYDE-QKnkryvCeq4ddx-3K3_c8oDXN0E6NvHlMn1q4XV59aHr0oL4f=w544-h544-l90-rj",
            ),
            sortOrder = 6,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333307",
            slug = "downtempo",
            name = "Ballad Tâm Trạng",
            tagline = "Chậm rãi sâu lắng",
            searchQuery = "nhạc ballad buồn việt nam",
            gradientStartHex = 0xFFF43F5E,
            gradientMidHex = 0xFFE11D48,
            gradientEndHex = 0xFF881337,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/BWWPHwXfVgu04ps_1LcrhywXxNj9CrC9CQXiF7HvHnc1hTNj7BuKQ21CHgZPw2vPdIH-bEbBYb6fTISnUw=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/CBcqwup1xTS5NjPhRrXvVqPylTxomL_OAIZbxqbadJRDDyrzoBhy1GCq-CKfT-0aL28xVfyS0DNHmgnn=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/SgwPoCoMGIVl7b_9Vs221MfFFqwus5Ix2obBSTlf4QbehERfVwfmQeO4kQxhCXPTB5V3f15dedAhXxYy=w544-h544-l90-rj",
            ),
            sortOrder = 7,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333308",
            slug = "acoustic",
            name = "Acoustic Việt",
            tagline = "Mộc mạc tự nhiên",
            searchQuery = "nhạc acoustic guitar việt nam",
            gradientStartHex = 0xFF22C55E,
            gradientMidHex = 0xFF15803D,
            gradientEndHex = 0xFF14532D,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/OORftKEC_ridaekY4y9ZWwE3utFkkMD48s9vpHImsob6t65AeIhxirTHmhpi6MEdyi5sfDuuMqI0XRI0ag=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/SgwPoCoMGIVl7b_9Vs221MfFFqwus5Ix2obBSTlf4QbehERfVwfmQeO4kQxhCXPTB5V3f15dedAhXxYy=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/jlda5BlJrebhzFL6gjoB2fXhffY74xCcKFwcWChSJ_h8t41j3uR1qaXvaLqMv3MemIzbAngmcw-G9Ziq=w544-h544-l90-rj",
            ),
            sortOrder = 8,
        ),
    )

    val onboardingGenres: List<GenreItem> = listOf(
        GenreItem(
            id = "33333333-3333-4333-8333-333333333309",
            slug = "vpop",
            name = "V-Pop Thịnh Hành",
            tagline = "Top hits Việt mới nhất",
            searchQuery = "nhạc trẻ vpop thịnh hành việt nam",
            gradientStartHex = 0xFFFF6B3D,
            gradientMidHex = 0xFFE11D48,
            gradientEndHex = 0xFF7F1D1D,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/wnhSwf3pm3Bz5w4HAT-KELF7JBC92oLFgjAl4KTQO4ze46D1DGZqYgTv-UW6QuEmmeE8uBFR-EyMiP8=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/FVMMVEPKZ0e7jBZG76mu_hNoqZJy-cdRukdE0rb54tNoHZhsgx-AyyG9iw5wxzEpyZZ3L_uCIFm8DVws=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/BWWPHwXfVgu04ps_1LcrhywXxNj9CrC9CQXiF7HvHnc1hTNj7BuKQ21CHgZPw2vPdIH-bEbBYb6fTISnUw=w544-h544-l90-rj",
            ),
            sortOrder = 0,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333310",
            slug = "rap_hiphop",
            name = "Rap / Hip-Hop",
            tagline = "Flow chất & beat cuốn",
            searchQuery = "nhạc rap việt hip hop thịnh hành",
            gradientStartHex = 0xFFA855F7,
            gradientMidHex = 0xFF7E22CE,
            gradientEndHex = 0xFF3B0764,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/KBIqnRPfgFdkPTL-jf3a3tYThe5oLEVrgSfpuu-QEiKYTMOKUyqe9BqC4qM4MeqEN32hDQqzn_pLkZWP=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/91vZ0OEBrvIC1aVs6VvVMZ_atFZGPe2-WWgn7JQxdF5HXy9unzWFF_foMGjb7rpSbS8FOsQgGH-VNYQ=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/8qk3C_zpd2FXHVN8BpMBFL6h9J5BlKlbcKOlvDMvIgBWBsAblDoTjU98RGbFH9DxtnN1X5zRzc9sSvWr=w544-h544-l90-rj",
            ),
            sortOrder = 1,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333311",
            slug = "rnb_soul",
            name = "R&B & Soul",
            tagline = "Mượt mà, cuốn hút",
            searchQuery = "nhạc r&b việt nam hiện đại",
            gradientStartHex = 0xFFF97316,
            gradientMidHex = 0xFFEA580C,
            gradientEndHex = 0xFF7C2D12,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/R_cjQK3wwLPEzri1jerx-79zgzGocoKvwGU3NMONaTsaMM0Idd641pfB8r5jgfpn6I8JAoFtf9RBIcI=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/Sz8X-Ezj4CRBKQT_O-sYUh555rKVwbiXSC-2cRGDKNBLoubmamHPe5RpYCfbkuaNaysPhdI2nFMrzzIH=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/feC0pVI-rr-ij3nRp0gXH98mKfKulgZiGqJUiQTUR5_ZvCquwxAXfkQAYUXeg7KCreSkbJN7ha8gvhg=w544-h544-p-l90-rj",
            ),
            sortOrder = 2,
        ),
        GenreItem(
            id = "33333333-3333-4333-8333-333333333312",
            slug = "global_pop",
            name = "Pop Quốc Tế",
            tagline = "US-UK Billboard hot",
            searchQuery = "pop hits global trending us uk",
            gradientStartHex = 0xFF38BDF8,
            gradientMidHex = 0xFF2563EB,
            gradientEndHex = 0xFF1E3A8A,
            coverUrls = listOf(
                "https://yt3.googleusercontent.com/mXJjWX4E6Gpr03CUYl18PdVXlczmoL2Tm-LEBGafIr_8smlHnl8AHniJu0_7Y80e-aeloJxcryQQx0ZJ=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/bTWlZSenrOAYgH4r6NAzyDraWQR_wLl3OuRexJ_8h3NZUVHEilRSzUmKNa9YMOFSVcF0YtOuzKdXrt2UHg=w544-h544-l90-rj",
                "https://yt3.googleusercontent.com/OhxDTHQOQzSrcdgH9hzqzp1v22GYDE-QKnkryvCeq4ddx-3K3_c8oDXN0E6NvHlMn1q4XV59aHr0oL4f=w544-h544-l90-rj",
            ),
            sortOrder = 3,
        ),
    ) + seedGenres

    fun findGenreSearchQuery(slug: String): String? =
        onboardingGenres.firstOrNull { it.slug.equals(slug, ignoreCase = true) }?.searchQuery

    val featuredArtists: List<FeaturedArtistItem> = listOf(
        FeaturedArtistItem("Sơn Tùng M-TP", "V-Pop / R&B", "https://yt3.googleusercontent.com/S5bQmIrhpUqIIwlSyhi64anj1XAubaCopBgFC8CHmkdpOUtZZFWvVNbACrwLPLObfF3Fy7Z8s-xjhv8=w544-h544-p-l90-rj", "UC3muIvzjhubNpJ4Pn_0kCQw", true),
        FeaturedArtistItem("HIEUTHUHAI", "Rapper / Ca sĩ", "https://lh3.googleusercontent.com/zvVDAiafCFQClD19w9ANrw4hay-sEDDFFFlABXNdUMzprlRu1jnXn4dCGjMhlUqwUIxwH3eP7Q5OUIQ=w544-h544-p-l90-rj", "UC-FbBvrUwI1CmCnurnJlc6Q", true),
        FeaturedArtistItem("SOOBIN", "R&B / Pop", "https://yt3.googleusercontent.com/Ve6oyP5FC8OdBCBj5FdlTYhwDSUiKromlbdkBVfbwqtjYI1yaNt6nycuGINg0tlOXfWyT2q2HQ=w544-h544-l90-rj", "UCbB39VCJGo7ZASuDAX5vTIA", true),
        FeaturedArtistItem("Vũ.", "Indie Pop", "https://lh3.googleusercontent.com/IRRuUsYfJEE8cWLXH-thptBytCjrUZNvoQScYnde9EIMgTgOD1kSggrUyBOKDTNH7oLyZUOJlYI6hwo=w544-h544-p-l90-rj", "UCtmovuboAb2Yi_bD0wqLP0Q", true),
        FeaturedArtistItem("Wren Evans", "Pop / Electro", "https://yt3.googleusercontent.com/GMSnJUF6_7p5W10tb9wA15hxQ76ID9bjPH1NstBVc_n4Ox0QnbneqN41Nhb4LP_CSp6QRg7bA1iPJxc=w544-h544-p-l90-rj", "UCsppqg4lgYAcpa-VMTE9_8Q", true),
        FeaturedArtistItem("MCK", "Rapper / R&B", "https://yt3.googleusercontent.com/2N99jZ4TXKkrxWbUqsDLtVYsTUcEbwRX_-9GGr27dvAREpQaXGZkia9RiW8AKy8p0B7nNheoRjMViYQ0=w544-h544-p-l90-rj", "UCDRWYq4se6zr4MCLBorlVZg", true),
        FeaturedArtistItem("tlinh", "Hip-Hop / R&B", "https://yt3.googleusercontent.com/feC0pVI-rr-ij3nRp0gXH98mKfKulgZiGqJUiQTUR5_ZvCquwxAXfkQAYUXeg7KCreSkbJN7ha8gvhg=w544-h544-p-l90-rj", "UC1sk5IAQQC3B5fK8CJznIpQ", true),
        FeaturedArtistItem("Wxrdie", "Hip-Hop", "https://lh3.googleusercontent.com/0PWKWyFhqw0A1XReyVCmYmYDHoAXeZtxqwfPfqlE1hQts38agKif_CrZWMqOX9QCgMaWc0O4b74QIeg=w544-h544-p-l90-rj", "UCW76P96SH92v44BsP5N1UAQ", true),
        FeaturedArtistItem("The Weeknd", "R&B / Pop", "https://lh3.googleusercontent.com/U-SAmNOu4TynE818gLCfKsuHZ0U5YNEtO9mrjSI9WCCKERs98LzrCal5kajBBTQNwdcisoB2Bn-pHp4=w544-h544-p-l90-rj", "UClYV6hHlupm_S_ObS1W-DYw", false),
        FeaturedArtistItem("Bruno Mars", "Funk / Pop", "https://lh3.googleusercontent.com/hnefGBrazRhn4Z92bdSZBUENl40ONjRiVDsmZKZh-WZ2iCKE-2c7KKR7SNcZfzLHoRyB3E6as8L87YA=w544-h544-p-l90-rj", "UCZn4r7heNOPY-C43YIywnVA", false),
        FeaturedArtistItem("Billie Eilish", "Alt-Pop", "https://lh3.googleusercontent.com/tQC4rOL6xz6FhmFr0ggQExxyGbYSOsyveXVSnPBh2WjEyIzQ9pMHablLJ-0GlMBrLBlBrbWQGmzrV6KN=w544-h544-p-l90-rj", "UCERrDZ8oN0U_n9MphMKERcg", false),
    )

    val vietnameseSection: YtmHomeSection = YtmHomeSection(
        title = "V-Pop Thịnh Hành",
        tracks = listOf(
            curated("7u4g483WTzw", "Đừng Làm Trái Tim Anh Đau", "Sơn Tùng M-TP", "UC3muIvzjhubNpJ4Pn_0kCQw", "Đừng Làm Trái Tim Anh Đau", 280, "https://yt3.googleusercontent.com/wnhSwf3pm3Bz5w4HAT-KELF7JBC92oLFgjAl4KTQO4ze46D1DGZqYgTv-UW6QuEmmeE8uBFR-EyMiP8=w544-h544-l90-rj", "2024"),
            curated("OooBom54-hQ", "Nhẹ Buông", "Hằng ssi", null, "Nhẹ Buông", 218, "https://yt3.googleusercontent.com/CBcqwup1xTS5NjPhRrXvVqPylTxomL_OAIZbxqbadJRDDyrzoBhy1GCq-CKfT-0aL28xVfyS0DNHmgnn=w544-h544-l90-rj", "2024"),
            curated("QGRMZW6nxzQ", "Không Thể Say", "HIEUTHUHAI", "UC-FbBvrUwI1CmCnurnJlc6Q", "Ai Cũng Phải Bắt Đầu Từ Đâu Đó", 189, "https://yt3.googleusercontent.com/FVMMVEPKZ0e7jBZG76mu_hNoqZJy-cdRukdE0rb54tNoHZhsgx-AyyG9iw5wxzEpyZZ3L_uCIFm8DVws=w544-h544-l90-rj", "2023"),
            curated("Kx4dmjbOaSU", "Giá Như", "SOOBIN", "UCbB39VCJGo7ZASuDAX5vTIA", "BẬT NÓ LÊN", 224, "https://yt3.googleusercontent.com/BWWPHwXfVgu04ps_1LcrhywXxNj9CrC9CQXiF7HvHnc1hTNj7BuKQ21CHgZPw2vPdIH-bEbBYb6fTISnUw=w544-h544-l90-rj", "2024"),
            curated("TD7hBpbF83s", "Lạ Lùng", "Vũ.", "UCtmovuboAb2Yi_bD0wqLP0Q", "Lạ Lùng", 262, "https://yt3.googleusercontent.com/SgwPoCoMGIVl7b_9Vs221MfFFqwus5Ix2obBSTlf4QbehERfVwfmQeO4kQxhCXPTB5V3f15dedAhXxYy=w544-h544-l90-rj", "2017"),
            curated("YyAAvw8Qf2c", "Từng Quen", "Wren Evans", "UCsppqg4lgYAcpa-VMTE9_8Q", "TỪNG QUEN", 175, "https://yt3.googleusercontent.com/Sz8X-Ezj4CRBKQT_O-sYUh555rKVwbiXSC-2cRGDKNBLoubmamHPe5RpYCfbkuaNaysPhdI2nFMrzzIH=w544-h544-l90-rj", "2023"),
            curated("hpNUnNyR_00", "Chìm Sâu", "MCK", "UCDRWYq4se6zr4MCLBorlVZg", "99%", 156, "https://yt3.googleusercontent.com/KBIqnRPfgFdkPTL-jf3a3tYThe5oLEVrgSfpuu-QEiKYTMOKUyqe9BqC4qM4MeqEN32hDQqzn_pLkZWP=w544-h544-l90-rj", "2022"),
            curated("CGkzH3MdlkI", "Cold Dern", "Wxrdie", "UCW76P96SH92v44BsP5N1UAQ", "TRÁCSTAR", 247, "https://yt3.googleusercontent.com/91vZ0OEBrvIC1aVs6VvVMZ_atFZGPe2-WWgn7JQxdF5HXy9unzWFF_foMGjb7rpSbS8FOsQgGH-VNYQ=w544-h544-l90-rj", "2024"),
            curated("CBtQ1QJbQYE", "Vài Câu Nói Có Khiến Người Thay Đổi", "Grey D", null, "vaicaunoicokhiennguoithaydoi", 226, "https://yt3.googleusercontent.com/OORftKEC_ridaekY4y9ZWwE3utFkkMD48s9vpHImsob6t65AeIhxirTHmhpi6MEdyi5sfDuuMqI0XRI0ag=w544-h544-l90-rj", "2022"),
            curated("oNEhUrDZ1Nw", "Anh Là Ngoại Lệ Của Em", "Phương Ly", null, "Anh Là Ngoại Lệ Của Em", 189, "https://yt3.googleusercontent.com/jlda5BlJrebhzFL6gjoB2fXhffY74xCcKFwcWChSJ_h8t41j3uR1qaXvaLqMv3MemIzbAngmcw-G9Ziq=w544-h544-l90-rj", "2023"),
        ),
    )

    val globalSection: YtmHomeSection = YtmHomeSection(
        title = "Nhạc Quốc Tế Nổi Bật",
        tracks = listOf(
            curated("DlFXDl_ROAM", "Die With A Smile", "Lady Gaga & Bruno Mars", "UCZn4r7heNOPY-C43YIywnVA", "MAYHEM", 252, "https://yt3.googleusercontent.com/RFK4wHeGqwI3DndbARbRJB21IC0TcmqnrlyjxYK7T-nC8wlIVbfxNaCIFKNvSpchDKmYyVLe1RN36w=w544-h544-l90-rj", "2024"),
            curated("WKZO-CWeOVA", "BIRDS OF A FEATHER", "Billie Eilish", "UCERrDZ8oN0U_n9MphMKERcg", "HIT ME HARD AND SOFT", 211, "https://yt3.googleusercontent.com/mXJjWX4E6Gpr03CUYl18PdVXlczmoL2Tm-LEBGafIr_8smlHnl8AHniJu0_7Y80e-aeloJxcryQQx0ZJ=w544-h544-l90-rj", "2024"),
            curated("J7p4bzqLvCw", "Blinding Lights", "The Weeknd", "UClYV6hHlupm_S_ObS1W-DYw", "After Hours", 202, "https://yt3.googleusercontent.com/R_cjQK3wwLPEzri1jerx-79zgzGocoKvwGU3NMONaTsaMM0Idd641pfB8r5jgfpn6I8JAoFtf9RBIcI=w544-h544-l90-rj", "2020"),
            curated("kIft-LUHHVA", "Espresso", "Sabrina Carpenter", null, "Short n' Sweet", 176, "https://yt3.googleusercontent.com/bTWlZSenrOAYgH4r6NAzyDraWQR_wLl3OuRexJ_8h3NZUVHEilRSzUmKNa9YMOFSVcF0YtOuzKdXrt2UHg=w544-h544-l90-rj", "2024"),
            curated("aC9HkZW2hZk", "Cruel Summer", "Taylor Swift", null, "Lover", 179, "https://yt3.googleusercontent.com/OhxDTHQOQzSrcdgH9hzqzp1v22GYDE-QKnkryvCeq4ddx-3K3_c8oDXN0E6NvHlMn1q4XV59aHr0oL4f=w544-h544-l90-rj", "2019"),
            curated("phLb_SoPBlA", "Not Like Us", "Kendrick Lamar", null, "Not Like Us", 275, "https://yt3.googleusercontent.com/8qk3C_zpd2FXHVN8BpMBFL6h9J5BlKlbcKOlvDMvIgBWBsAblDoTjU98RGbFH9DxtnN1X5zRzc9sSvWr=w544-h544-l90-rj", "2024"),
        ),
    )

    val defaultHomeSections: List<YtmHomeSection> = listOf(vietnameseSection, globalSection)

    val allCuratedTracks: List<Track>
        get() = vietnameseSection.tracks + globalSection.tracks

    private fun curated(
        videoId: String,
        title: String,
        artist: String,
        artistId: String?,
        album: String,
        durationSec: Int,
        coverUrl: String,
        releaseYear: String?,
    ): Track = Track(
        id = "ytm:$videoId",
        videoId = videoId,
        title = title,
        artistName = artist,
        artistId = artistId,
        albumTitle = album,
        durationSec = durationSec,
        coverUrl = coverUrl,
        sourceType = AudioSourceType.YOUTUBE,
        releaseYear = releaseYear,
    )
}
