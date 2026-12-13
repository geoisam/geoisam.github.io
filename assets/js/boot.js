// 首帧脚本（<head> 内同步执行）：提前落好主题与侧栏状态，并兜底移除 preloader

;(function () {
    "use strict"

    var THEME_KEY = "theme"
    var SIDEBAR_KEY = "sidebar"
    var PRELOADER_DELAY = 321 // load 之后再等一会儿，给过渡留时间
    var PRELOADER_MAX_WAIT = 3210 // 兜底：图片 404 之类把 load 卡住时也能摘掉

    // 隐私模式下 localStorage 读写都会抛错，一律当作没存过
    function read(key) {
        try {
            return localStorage.getItem(key)
        } catch (error) {
            return null
        }
    }

    function applyTheme() {
        var theme = read(THEME_KEY)
        if (theme !== "light" && theme !== "dark" && theme !== "auto") theme = "auto"

        var root = document.documentElement
        root.className = "mdui-theme-" + theme

        // 先手工写一份 color-scheme 顶住首帧，等 main.js 里 mdui.setTheme() 接管后清掉
        var prefersDark = typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-color-scheme: dark)").matches
        var dark = theme === "dark" || (theme === "auto" && prefersDark)
        root.style.colorScheme = dark ? "dark" : "light"
    }

    function applySidebarState() {
        // 注意顺序：先写完 className 再加类，不然会被上面的赋值冲掉
        if (read(SIDEBAR_KEY) === "collapsed") {
            document.documentElement.classList.add("sidebar-collapsed")
        }
    }

    function watchPreloader() {
        var removed = false

        function hide() {
            if (removed) return
            removed = true
            var node = document.getElementById("preloader")
            if (node) node.remove()
        }

        // 在 head 里就注册，保证 load 事件无论多早发生都能被接住
        window.addEventListener("load", function () {
            setTimeout(hide, PRELOADER_DELAY)
        }, { once: true })

        setTimeout(hide, PRELOADER_MAX_WAIT)
    }

    applyTheme()
    applySidebarState()
    watchPreloader()
})()
