package com.nguyentaiphat.mussy.core.database.di

import android.content.Context
import androidx.room.Room
import com.nguyentaiphat.mussy.core.database.MussyDatabase
import com.nguyentaiphat.mussy.core.database.dao.DownloadDao
import com.nguyentaiphat.mussy.core.database.dao.LibraryDao
import com.nguyentaiphat.mussy.core.database.dao.ListeningEventDao
import com.nguyentaiphat.mussy.core.database.dao.LocalMusicDao
import com.nguyentaiphat.mussy.core.database.dao.LyricsDao
import com.nguyentaiphat.mussy.core.database.dao.PlaybackSessionDao
import com.nguyentaiphat.mussy.core.database.dao.SearchHistoryDao
import com.nguyentaiphat.mussy.core.database.prefs.CookieStore
import com.nguyentaiphat.mussy.core.database.prefs.EncryptedCookieStore
import dagger.Binds
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {
    @Provides
    @Singleton
    fun provideMussyDatabase(
        @ApplicationContext context: Context,
    ): MussyDatabase = Room.databaseBuilder(
        context,
        MussyDatabase::class.java,
        "mussy.db",
    )
        .addMigrations(
            MussyDatabase.MIGRATION_1_2,
            MussyDatabase.MIGRATION_2_3,
            MussyDatabase.MIGRATION_3_4,
        )
        .fallbackToDestructiveMigration(dropAllTables = false)
        .build()

    @Provides
    fun providePlaybackSessionDao(db: MussyDatabase): PlaybackSessionDao =
        db.playbackSessionDao()

    @Provides
    fun provideSearchHistoryDao(db: MussyDatabase): SearchHistoryDao =
        db.searchHistoryDao()

    @Provides
    fun provideLibraryDao(db: MussyDatabase): LibraryDao =
        db.libraryDao()

    @Provides
    fun provideLocalMusicDao(db: MussyDatabase): LocalMusicDao =
        db.localMusicDao()

    @Provides
    fun provideLyricsDao(db: MussyDatabase): LyricsDao =
        db.lyricsDao()

    @Provides
    fun provideDownloadDao(db: MussyDatabase): DownloadDao =
        db.downloadDao()

    @Provides
    fun provideListeningEventDao(db: MussyDatabase): ListeningEventDao =
        db.listeningEventDao()
}

@Module
@InstallIn(SingletonComponent::class)
abstract class CookieStoreModule {
    @Binds
    @Singleton
    abstract fun bindCookieStore(impl: EncryptedCookieStore): CookieStore
}
