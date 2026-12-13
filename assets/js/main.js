// 站点逻辑：工具 → 渲染 → 主题 → 侧栏 → 回到顶部 → 头像 → 壁纸，入口在文件末尾

;(function () {
    "use strict"

    // ---------------- 小工具 ----------------

    const $ = (selector, root = document) => root.querySelector(selector)
    const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))

    // 侧栏高亮与回到顶部共用一条 rAF 节流的滚动监听
    const scrollTasks = []
    let scrollQueued = false

    window.addEventListener("scroll", () => {
        if (scrollQueued || !scrollTasks.length) return
        scrollQueued = true
        requestAnimationFrame(() => {
            scrollQueued = false
            for (let i = 0; i < scrollTasks.length; i++) scrollTasks[i]()
        })
    }, { passive: true })

    const onScroll = (task) => scrollTasks.push(task)

    function readStorage(key) {
        try {
            return localStorage.getItem(key)
        } catch (error) {
            // 隐私模式下读写都会被拒，当作没存过
            return null
        }
    }

    function writeStorage(key, value) {
        try {
            localStorage.setItem(key, value)
        } catch (error) {
            // 写不进去就只在本次会话内生效
        }
    }

    const EMPTY_TEXT = "\u2014"

    // 表格里的空值统一成「—」，全角空格之类也算空
    function formatValue(value) {
        const text = typeof value === "string" ? value.trim() : value
        return text === null || text === undefined || text === "" ? EMPTY_TEXT : text
    }

    // 秒级时间戳 → "YYYY-MM-DD HH:mm:ss"
    function formatTimestamp(ts) {
        const d = new Date(ts * 1000)
        const pad = (n) => String(n).padStart(2, "0")
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    }

    // 日期与时分秒之间留一个空格作为折行点（配合 style.css 的 .st-time）
    function formatTableTime(ts) {
        const [date, clock] = formatTimestamp(ts).split(" ")
        return `<span class="st-date">${date}</span> <span class="st-clock">${clock}</span>`
    }

    function preloadImage(url) {
        return new Promise((resolve) => {
            const image = new Image()
            image.onload = () => resolve(true)
            image.onerror = () => resolve(false)
            image.src = url
        })
    }

    // ---------------- 渲染：数据 → HTML ----------------

    function renderLinks(items) {
        return items.map(({ link, title, icon }) =>
            `<li><a href="${link}" target="_blank" rel="noopener noreferrer" title="${title}">${icon}</a></li>`
        ).join("")
    }

    function renderSkills(items) {
        return items.map(({ name, desc, progress }) => `
            <div class="col my-3">
                <h6 class="fw-bold my-2">${name}</h6>
                <mdui-tooltip placement="bottom" content="${desc}">
                    <mdui-linear-progress value="${progress}" max="100"></mdui-linear-progress>
                </mdui-tooltip>
            </div>`).join("")
    }

    function renderTable(items) {
        const rows = items.map(({ time, name, amount, payment }) => {
            const wechat = payment === 1
            return `<tr>
                <td class="st-time">${formatTableTime(time)}</td>
                <td class="st-name">${formatValue(name)}</td>
                <td class="st-amount"><span class="st-currency">\u00A5</span>${Number(amount).toFixed(2)}</td>
                <td><span class="st-tag st-tag--${wechat ? "wechat" : "alipay"}">${wechat ? "微信" : "支付宝"}</span></td>
            </tr>`
        }).join("")

        return `<table class="sponsor-table">
            <thead>
                <tr>
                    <th scope="col">时间</th>
                    <th scope="col">用户名</th>
                    <th scope="col" class="st-amount">金额</th>
                    <th scope="col">渠道</th>
                </tr>
            </thead>
            <tbody>${rows}</tbody>
        </table>`
    }

    // 图标用内联 background-image（相对路径按文档解析），底图的铺法统一交给样式表
    function renderFriendCard({ name, desc, icon, href }) {
        const card = `<mdui-card class="py-2" style="background-image:url('${icon}')" variant="filled" href="${href}" target="_blank" rel="noopener">
            <div class="fw-bold">${name}</div>
        </mdui-card>`

        return `<div class="p-2">
            ${desc ? `<mdui-tooltip placement="bottom" content="${desc}">${card}</mdui-tooltip>` : card}
        </div>`
    }

    // 友链申请固定排在第一位
    const APPLY_CARD = {
        name: "友链申请",
        desc: "",
        icon: "assets/img/github.svg",
        href: "https://github.com/geoisam/geoisam.github.io/issues/1",
    }

    function renderFriends(items) {
        const cards = items.map(({ name, desc, icon, link }) => ({
            name,
            // 空描述不产出 tooltip，避免卡片悬停时弹出一个「—」
            desc: desc ? formatValue(desc) : "",
            icon,
            href: link,
        }))

        return [APPLY_CARD, ...cards].map(renderFriendCard).join("")
    }

    // 四个注入口，数据取自 data.js 的全局常量
    function mountContent() {
        const targets = [
            ["#home .contact", renderLinks, links],
            ["#skills .skills", renderSkills, skills],
            ["#sponsor .sponsor", renderTable, sponsor],
            ["#friends .friends", renderFriends, friends],
        ]

        targets.forEach(([selector, render, data]) => {
            const node = $(selector)
            if (node) node.innerHTML = render(data)
        })
    }

    // ---------------- 主题模式（boot.js 负责首帧，这里让 mdui 接管）----------------

    const THEME_KEY = "theme"
    const THEME_ICONS = {
        light: "light_mode--outlined",
        dark: "dark_mode--outlined",
        auto: "contrast--outlined",
    }

    function readTheme() {
        const saved = readStorage(THEME_KEY)
        return saved === "light" || saved === "dark" ? saved : "auto"
    }

    function initTheme() {
        const menu = $("#top-bar .theme")
        const icon = $("#top-bar .mode")
        let current = readTheme()

        function applyTheme(mode) {
            mdui.setTheme(mode)
            writeStorage(THEME_KEY, mode)
            if (icon) icon.icon = THEME_ICONS[mode] || THEME_ICONS.auto
        }

        applyTheme(current)
        // 首帧脚本临时写的 color-scheme 交给 mdui 接管
        document.documentElement.style.removeProperty("color-scheme")

        if (!menu) return
        menu.value = current

        $$(".item", menu).forEach((item) => {
            item.addEventListener("click", () => {
                // 用自己记的当前值判断，mdui 的点击处理会抢先标 selected
                const mode = item.getAttribute("value")
                if (mode === current) return
                current = mode
                applyTheme(mode)
            })
        })
    }

    // ---------------- 侧栏：桌面端常驻可收起，窄屏为滑出抽屉 + 遮罩 ----------------

    const DESKTOP_QUERY = "(min-width: 1080px)"
    const SIDEBAR_KEY = "sidebar"

    function initSidebar() {
        const sidebar = $("#sidebar")
        const scrim = $("#sidebar-scrim")
        const menuBtn = $("#menu-btn")
        const menuIcon = $("#menu-icon")
        const topbar = $("#topbar-wrap")
        const app = $("#app")
        if (!sidebar || !menuBtn || !app) return

        const root = document.documentElement
        const desktopMq = window.matchMedia(DESKTOP_QUERY)
        const navItems = $$(".nav-item[href]", sidebar)

        // 只跟踪落在第二屏里的锚点（#home 属于首屏，滚到第二屏之前侧栏根本不显示）
        const spy = navItems
            .map((item) => ({ item, target: item.hash.length > 1 ? $(item.hash) : null }))
            .filter(({ target }) => target && app.contains(target))

        let desktop = desktopMq.matches
        let collapsed = readStorage(SIDEBAR_KEY) === "collapsed"
        let drawerOpen = false
        let activeItem = null

        // 实时判断是否已进入第二屏，scroll 漏事件时按钮也不会失效
        function isInApp() {
            return app.getBoundingClientRect().top <= 0
        }

        function topbarHeight() {
            if (!topbar) return 64
            return Math.round(topbar.getBoundingClientRect().height) || 64
        }

        // 顶栏高度是侧栏起始位置、锚点留白的唯一来源，统一写进 CSS 变量
        function syncMetrics() {
            root.style.setProperty("--topbar-h", topbarHeight() + "px")
        }

        function syncMenu() {
            if (!menuIcon) return
            let name = "menu"
            let label = "打开导航"
            if (desktop) {
                name = collapsed ? "menu" : "menu_open"
                label = collapsed ? "展开侧栏" : "收起侧栏"
            } else if (drawerOpen) {
                name = "close"
                label = "关闭导航"
            }
            if (menuIcon.textContent !== name) menuIcon.textContent = name
            menuBtn.setAttribute("aria-label", label)
        }

        function setCollapsed(next) {
            collapsed = next
            writeStorage(SIDEBAR_KEY, next ? "collapsed" : "expanded")
            root.classList.toggle("sidebar-collapsed", next)
            syncMenu()
        }

        function openDrawer() {
            if (desktop || drawerOpen || !isInApp()) return
            drawerOpen = true
            root.classList.add("sidebar-open")
            // 读一次几何属性把样式算完：面板刚从 visibility:hidden 转过来，不刷新直接 focus 会被忽略
            void sidebar.offsetWidth
            syncMenu()
            // 焦点落在面板本身（不画描边），键盘用户 Tab 就能进到第一个条目
            sidebar.focus({ preventScroll: true })
        }

        function closeDrawer(options) {
            if (!drawerOpen) return
            drawerOpen = false
            root.classList.remove("sidebar-open")
            syncMenu()
            if (!options || options.restoreFocus !== false) {
                menuBtn.focus({ preventScroll: true })
            }
        }

        // 高亮当前所在小节：从前往后找最后一个已经越过顶栏的 section
        function updateActive() {
            if (!spy.length) return
            const threshold = topbarHeight() + 24
            let current = null

            for (let i = 0; i < spy.length; i++) {
                if (spy[i].target.getBoundingClientRect().top > threshold) break
                current = spy[i].item
            }

            if (current === activeItem) return
            if (activeItem) {
                activeItem.classList.remove("is-active")
                activeItem.removeAttribute("aria-current")
            }
            activeItem = current
            if (activeItem) {
                activeItem.classList.add("is-active")
                activeItem.setAttribute("aria-current", "location")
            }
        }

        function measure() {
            // 一旦滚回首屏，抽屉必须收起（顶栏这时也会随之滚走）
            if (!isInApp() && drawerOpen) closeDrawer({ restoreFocus: false })
            updateActive()
        }

        menuBtn.addEventListener("click", () => {
            if (desktop) {
                setCollapsed(!collapsed)
                return
            }
            if (drawerOpen) closeDrawer()
            else openDrawer()
        })

        if (scrim) {
            scrim.addEventListener("click", () => closeDrawer())
        }

        document.addEventListener("keydown", (event) => {
            if (event.key !== "Escape" || !drawerOpen) return
            event.preventDefault()
            closeDrawer()
        })

        // 窄屏点菜单项：先收抽屉再脚本滚动（默认锚点跳转会被锁滚动吞掉）
        navItems.forEach((item) => {
            item.addEventListener("click", (event) => {
                if (desktop || !drawerOpen) return
                const { hash } = item
                closeDrawer()
                if (hash.length < 2) return

                const target = $(hash)
                if (!target) return

                event.preventDefault()
                if (history.pushState) history.pushState(null, "", hash)
                // 等 overflow 解锁后一帧再滚，scroll-padding-top 会自动让出顶栏高度
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        target.scrollIntoView({ behavior: "smooth", block: "start" })
                    })
                })
            })
        })

        // 断点来回切：窄屏的抽屉状态不带到桌面端
        desktopMq.addEventListener("change", () => {
            const next = desktopMq.matches
            if (next === desktop) return
            desktop = next
            if (drawerOpen) closeDrawer({ restoreFocus: false })
            syncMenu()
        })

        // 顶栏高度只在断点/字体加载后可能变化，用 ResizeObserver 跟着走
        if (topbar && typeof ResizeObserver === "function") {
            new ResizeObserver(syncMetrics).observe(topbar)
        } else {
            window.addEventListener("resize", syncMetrics, { passive: true })
        }

        // boot.js 已写过折叠类，这里再同步一次以便自愈
        root.classList.toggle("sidebar-collapsed", collapsed)
        syncMetrics()
        syncMenu()

        onScroll(measure)

        window.addEventListener("load", () => {
            syncMetrics()
            measure()
        })
        window.addEventListener("hashchange", measure)

        // 深链跳转可能早于脚本，补几帧等布局落定
        let frames = 0
        function bootTick() {
            measure()
            if (++frames < 20) requestAnimationFrame(bootTick)
        }
        requestAnimationFrame(bootTick)
    }

    // ---------------- 回到顶部 ----------------

    function initBackToTop() {
        const btn = $("#back-to-top")
        const app = $("#app")
        if (!btn) return

        let threshold = 0

        // 分界只在初始化 / resize / load 时算一次，避免滚动里反复触发同步布局
        function syncThreshold() {
            threshold = app ? app.offsetTop : window.innerHeight
        }

        function update() {
            btn.classList.toggle("visible", window.scrollY >= threshold)
        }

        function refresh() {
            syncThreshold()
            update()
        }

        refresh()
        onScroll(update)
        window.addEventListener("resize", refresh, { passive: true })
        window.addEventListener("load", refresh)
        btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }))
    }

    // ---------------- 头像：QQ 头像加载成功才替换，失败由 CSS 默认图兜底 ----------------

    const AVATAR_URL = "https://q1.qlogo.cn/g?b=qq&nk=2858727468&s=0"

    async function initAvatar() {
        const avatar = $("#home .avatar")
        if (!avatar) return
        if (await preloadImage(AVATAR_URL)) {
            avatar.style.backgroundImage = `url("${AVATAR_URL}")`
        }
    }

    // ---------------- Bing 每日壁纸：多镜像并发取回，缓存 1 小时 ----------------

    const WALLPAPER_KEY = "wallpaper"
    const WALLPAPER_TTL = 60 * 60 * 1000 // 缓存有效期：1 小时
    const BING_JSON_PATH = "raw.githubusercontent.com/zkeq/Bing-Wallpaper-Action/main/data/zh-CN_update.json"
    const BING_SOURCES = [
        "gh-proxy.com",
        "ghproxy.net",
        "ghproxy.icu",
        "ghfast.top",
    ].map((host) => `https://${host}/${BING_JSON_PATH}`)
        .concat(`https://${BING_JSON_PATH}`)
    const BING_TIMEOUT = 6000

    function wallpaperUrl(model) {
        const image = model && model.images && model.images[0]
        const url = image && image.url
        return typeof url === "string" && url ? url : ""
    }

    function isWallpaperModel(model) {
        return wallpaperUrl(model) !== ""
    }

    function readWallpaperCache() {
        try {
            const raw = readStorage(WALLPAPER_KEY)
            if (!raw) return null

            const entry = JSON.parse(raw)
            if (!isWallpaperModel(entry && entry.model)) return null

            const savedAt = Number(entry.savedAt)
            return { model: entry.model, savedAt: Number.isFinite(savedAt) && savedAt > 0 ? savedAt : 0 }
        } catch (error) {
            return null
        }
    }

    function saveWallpaper(model) {
        writeStorage(WALLPAPER_KEY, JSON.stringify({ savedAt: Date.now(), model }))
    }

    // 并发请求所有源，第一个拿到合法数据的胜出，其余请求直接中断
    function fetchWallpaper() {
        if (typeof fetch !== "function") return Promise.reject(new Error("fetch unavailable"))

        const controllers = BING_SOURCES.map(() => new AbortController())
        const attempts = BING_SOURCES.map((source, index) => {
            const controller = controllers[index]
            const timer = setTimeout(() => controller.abort(), BING_TIMEOUT)

            return fetch(source, { signal: controller.signal, cache: "no-store", credentials: "omit" })
                .then((response) => {
                    if (!response.ok) throw new Error(`${source} -> HTTP ${response.status}`)
                    return response.json()
                })
                .then((model) => {
                    if (!isWallpaperModel(model)) throw new Error(`${source} -> invalid payload`)
                    return model
                })
                .finally(() => clearTimeout(timer))
        })

        return Promise.any(attempts).finally(() => {
            controllers.forEach((controller) => controller.abort())
        })
    }

    // 预加载成功后写入背景，返回是否真的用上了
    function applyWallpaper(home, model) {
        const path = wallpaperUrl(model)
        if (!path) return Promise.resolve(false)

        const url = new URL(path, "https://www.bing.com").href
        return preloadImage(url).then((loaded) => {
            if (!loaded) return false
            home.style.backgroundImage = `url("${url.replace(/"/g, '\\"')}")`
            return true
        })
    }

    async function initWallpaper() {
        const home = $("#home")
        if (!home) return

        const cache = readWallpaperCache()
        if (cache) {
            const applied = applyWallpaper(home, cache.model)
            // 缓存还在 1 小时内且已挂上：直接收工，不发任何请求
            if (Date.now() - cache.savedAt < WALLPAPER_TTL && (await applied)) return
            // 否则先把旧图挂上当占位，再去拿新数据，避免首屏空着等网络
        }

        let model
        try {
            model = await fetchWallpaper()
        } catch (error) {
            // 所有源都失败：不重试，保留 background.png 或刚才挂上的旧缓存
            return
        }

        saveWallpaper(model)
        await applyWallpaper(home, model)
    }

    // ---------------- 入口 ----------------

    function init() {
        mountContent() // 先把数据铺进 DOM，其余功能不依赖渲染结果
        initTheme()
        initSidebar()
        initBackToTop()
        initAvatar()
        initWallpaper()
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, { once: true })
    } else {
        init()
    }

})()
