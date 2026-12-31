pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "MussyAndroid"
include(
    ":app",
    ":core:model",
    ":core:database",
    ":core:ytmusic",
    ":core:lyrics",
    ":core:audio",
    ":core:sync",
    ":core:designsystem",
    ":feature:home",
    ":feature:explore",
    ":feature:search",
    ":feature:artist",
    ":feature:library",
    ":feature:player",
    ":feature:soundstudio",
    ":feature:recap",
    ":widget",
)
