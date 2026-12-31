package com.nguyentaiphat.mussy.core.audio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AndroidAutoBrowseIdsTest {

    @Test
    fun encodesAndParsesPlaylistBrowseNodeIds() {
        val nodeId = AndroidAutoLibraryCallback.playlistNodeId("pl_chill_01")
        assertEquals("mussy_playlist:pl_chill_01", nodeId)
        assertEquals("pl_chill_01", AndroidAutoLibraryCallback.parsePlaylistIdFromNode(nodeId))
        assertNull(AndroidAutoLibraryCallback.parsePlaylistIdFromNode(AndroidAutoLibraryCallback.ROOT_ID))
        assertNull(AndroidAutoLibraryCallback.parsePlaylistIdFromNode("mussy_playlist:"))
    }

    @Test
    fun paginatesBrowseChildrenSafely() {
        val items = (1..10).toList()
        assertEquals(listOf(1, 2, 3), AndroidAutoLibraryCallback.paginate(items, page = 0, pageSize = 3))
        assertEquals(listOf(10), AndroidAutoLibraryCallback.paginate(items, page = 3, pageSize = 3))
        assertEquals(emptyList<Int>(), AndroidAutoLibraryCallback.paginate(items, page = 5, pageSize = 3))
        assertEquals(emptyList<Int>(), AndroidAutoLibraryCallback.paginate(items, page = -1, pageSize = 3))
    }
}
