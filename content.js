(function () {
  'use strict';

  let language = 'zh-CN';
  let uiStyle = 'retro';
  let uiAccent = 'paper';
  let retroAccent = 'paper';
  let modernAccent = 'mono';
  let showFolderTags = false;
  let enableStarred = false;
  let settingsUpdatedAt = 0;
  const RETRO_ACCENTS = ['paper', 'mac', 'amber'];
  const MODERN_ACCENTS = ['mono', 'blue', 'indigo'];
  const SETTINGS_CACHE_KEY = 'gbm:settings:v1';
  const STARRED_CACHE_KEY = 'gbm:starred:v1';
  const SETTING_KEYS = [
    'language',
    'uiStyle',
    'uiAccent',
    'retroAccent',
    'modernAccent',
    'showFolderTags',
    'enableStarred',
    'starredCollapsed',
    'settingsUpdatedAt'
  ];
  const touchedSettingKeys = new Set();
  const t = (chinese, english) => language === 'en' ? english : chinese;

  const state = {
    selected: new Map(),
    toolbar: null,
    bodyObserver: null,
    sidebarObserver: null,
    themeObserver: null,
    sidebar: null,
    decorateTimer: null,
    sidebarTimer: null,
    busy: false,
    accessToken: null,
    tokenPromise: null,
    selectController: null,
    knownAllIds: null,
    projectById: new Map(),
    movedIds: new Set(),
    projectColors: new Map(),
    projectRows: new WeakMap(),
    projectSlots: new Map(),
    pendingProjectChecks: new Map(),
    projectCheckTimer: null,
    hiddenIds: new Set(),
    hiddenRows: new WeakMap(),
    projectLookupTimer: null,
    projectLookupPromise: null,
    projectLookupAt: 0,
    projectLookupUnavailable: false,
    checkedProjectIds: new Set(),
    apiProjects: [],
    apiProjectsAt: 0,
    apiProjectsPromise: null,
    starred: new Map(),
    starredCollapsed: false,
    starredSection: null,
    starredSignature: '',
    starredTouched: false
  };

  // 同时兼容 /c/id 和 https://chatgpt.com/c/id 两种链接形式。
  const SELECTOR = 'a[href*="/c/"]';
  const ORIGIN = window.location.origin;
  const BATCH_CONCURRENCY = 4;
  const LIST_PAGE_SIZE = 100;
  const STAR_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.6 15.09 8.86 22 9.87 17 14.74 18.18 21.62 12 18.37 5.82 21.62 7 14.74 2 9.87 8.91 8.86 12 2.6"/></svg>';
  const CHEVRON_ICON_SVG = '<svg class="gbm-starred-section__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
  const HEADING_SELECTOR = 'span, div, p, h1, h2, h3, h4, h5, h6, button, summary, header, label, [role="heading"]';
  const RECENT_HEADING_RE = /^(最近|最近聊天|最近对话|最近会话|最近使用|你的聊天|你的对话|我的聊天|我的对话|全部聊天|全部对话|所有聊天|所有对话|其他聊天|个人聊天|聊天记录|聊天列表|聊天|对话|历史记录|历史对话|历史|今天|昨天|本周|上周|本月|上月|更早|前\s*\d+\s*天|过去\s*\d+\s*天|最近\s*\d+\s*天|\d{4}\s*年\s*\d{1,2}\s*月|Recents?|Recent chats?|Recent conversations?|Your chats?|My chats?|All chats?|Chats?|Conversations?|History|Today|Yesterday|This week|Last week|Earlier|Older|Previous \d+ Days|Last \d+ Days|January|February|March|April|May|June|July|August|September|October|November|December)(?:\s*[\(（]?\d+[\)）]?)?$/i;
  const PROJECT_HEADING_RE = /^(项目|我的项目|Projects?)(?:\s*[\(（]?\d+[\)）]?)?$/i;
  const OTHER_HEADING_RE = /^(已归档|Archived|探索|Explore|GPTs?)$/i;

  function conversationId(link) {
    return new URL(link.href).pathname.split('/').filter(Boolean).pop();
  }

  function titleOf(link) {
    const copy = link.cloneNode(true);
    copy.querySelectorAll('.gbm-project-tag, .gbm-star-btn').forEach((node) => node.remove());
    return (copy.textContent || '').replace(/\s+/g, ' ').trim() || 'Untitled conversation';
  }

  function isConversationLink(link) {
    return link.matches(SELECTOR) && !link.closest('.gbm-starred-section') && Boolean(conversationId(link));
  }

  function ensureToolbar() {
    if (state.toolbar?.isConnected) return state.toolbar;

    const toolbar = document.createElement('div');
    toolbar.className = 'gbm-toolbar';
    toolbar.innerHTML = `
      <div class="gbm-toolbar__body">
        <div class="gbm-toolbar__top">
          <label class="gbm-select-all"><input type="checkbox" data-gbm-select-all> <span data-gbm-select-label></span></label>
          <span class="gbm-count"></span>
          <button class="gbm-close" type="button" aria-label="Close"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        </div>
        <div class="gbm-actions">
          <button type="button" data-gbm-action="archive"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg><span data-gbm-action-label></span></button>
          <button type="button" data-gbm-action="move"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/><path d="M12 10v6"/><path d="m15 13-3 3-3-3"/></svg><span data-gbm-action-label></span></button>
          <button type="button" data-gbm-action="export"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg><span data-gbm-action-label></span></button>
          <button type="button" class="gbm-danger" data-gbm-action="delete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg><span data-gbm-action-label></span></button>
        </div>
        <div class="gbm-status" role="status" aria-live="polite"></div>
      </div>`;

    toolbar.querySelector('[data-gbm-select-all]').addEventListener('change', (event) => {
      if (event.target.checked) void selectAllConversations();
      else clearSelection();
    });
    toolbar.querySelector('.gbm-close').addEventListener('click', clearSelection);
    toolbar.querySelectorAll('[data-gbm-action]').forEach((button) => {
      button.addEventListener('click', () => runAction(button.dataset.gbmAction));
    });

    document.body.appendChild(toolbar);
    state.toolbar = toolbar;
    updateToolbarLabels(toolbar);
    return toolbar;
  }

  function updateToolbarLabels(toolbar) {
    toolbar.querySelector('[data-gbm-select-label]').textContent = t('全选未归档', 'Select all unarchived');
    const closeBtn = toolbar.querySelector('.gbm-close');
    closeBtn.title = t('取消选择', 'Clear selection');
    closeBtn.setAttribute('aria-label', t('取消选择', 'Clear selection'));
    toolbar.querySelectorAll('[data-gbm-action]').forEach((button) => {
      const label = button.querySelector('[data-gbm-action-label]');
      if (label) label.textContent = actionLabel(button.dataset.gbmAction);
      else button.textContent = actionLabel(button.dataset.gbmAction);
    });
  }

  function getConversationLinks() {
    return allConversationLinks().filter((link) => !state.hiddenIds.has(conversationId(link)));
  }

  function allConversationLinks() {
    const root = state.sidebar || document;
    return [...root.querySelectorAll(SELECTOR)].filter(isConversationLink);
  }

  function conversationRow(link) {
    const cached = state.hiddenRows.get(link);
    if (cached?.isConnected) return cached;
    let row = link.closest('[data-sidebar-item="true"]') || link;
    const maxHeight = Math.max(64, link.getBoundingClientRect().height * 2);
    // 向外找到完整的列表行，但不要隐藏整个分组或侧边栏。
    for (let level = 0; level < 5; level += 1) {
      const parent = row.parentElement;
      if (!parent || parent.matches('nav, aside') || parent.querySelectorAll(SELECTOR).length !== 1) break;
      if (parent.querySelector('h1, h2, h3, [role="heading"]')) break;
      if (parent.getBoundingClientRect().height > maxHeight) break;
      row = parent;
    }
    state.hiddenRows.set(link, row);
    return row;
  }

  function decorate() {
    const projects = sidebarProjects();
    syncProjectNames(projects);
    // 按侧栏顺序分配颜色，优先拉开相邻项目；已分配的名称在折叠后保持原色。
    projects.slice().sort((a, b) => a.link === b.link ? 0
      : a.link.compareDocumentPosition(b.link) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
      .forEach((project) => projectColor(project.name));
    const links = allConversationLinks();
    const { byLink: projectByLink, folderLinks, headings } = projectAssignments(links, projects);
    const allProjects = mergeProjects(projects, state.apiProjects);
    const directProjects = new Map();
    links.forEach((link) => {
      const project = projectForConversation(link, allProjects, projectByLink);
      if (!project) return;
      const descriptor = { name: project.name, key: projectPath(project.link) || project.key };
      const id = conversationId(link);
      // 侧栏旧行和移动前发出的标签查询可能晚于 PATCH 返回。
      if (state.hiddenIds.has(id)) return;
      if (state.movedIds.has(id)) {
        if (state.projectById.get(id)?.key !== descriptor.key) return;
        state.movedIds.delete(id);
      }
      directProjects.set(link, descriptor);
      state.projectById.set(id, descriptor);
    });
    links.forEach((link) => {
      const id = conversationId(link);
      if (state.knownAllIds && !state.knownAllIds.has(id) && !state.hiddenIds.has(id)) {
        state.knownAllIds = null;
      }
      if (state.hiddenIds.has(id)) {
        conversationRow(link).classList.add('gbm-hidden');
        const box = link.querySelector('.gbm-checkbox');
        if (box) box.checked = false;
        return;
      }
      // 默认直接显示最近聊天（非项目文件夹内）的标签；开启“文件夹内显示标签”后项目子聊天也显示。
      const tagProject = (showFolderTags || !folderLinks.has(link))
        ? (directProjects.get(link) || state.projectById.get(id))
        : null;
      const existingBox = link.querySelector('.gbm-checkbox');
      if (link.dataset.gbmReady && existingBox) {
        existingBox.title = t('选择此对话', 'Select this conversation');
        existingBox.checked = state.selected.has(id);
      } else {
        link.dataset.gbmReady = '1';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.className = 'gbm-checkbox';
        box.title = t('选择此对话', 'Select this conversation');
        box.checked = state.selected.has(id);
        box.addEventListener('pointerdown', (event) => event.stopPropagation());
        box.addEventListener('mousedown', (event) => event.stopPropagation());
        box.addEventListener('click', (event) => event.stopPropagation());
        box.addEventListener('change', () => {
          setStatus('');
          const currentId = conversationId(link);
          if (box.checked) state.selected.set(currentId, { id: currentId, title: titleOf(link), link });
          else state.selected.delete(currentId);
          refresh();
        });
        link.classList.add('gbm-conversation');
        link.prepend(box);
      }
      updateStarButton(link, id);
      updateProjectTag(link, tagProject);
    });
    syncStarredMetadata(links);
    renderStarredSection(headings, projects, links);
    refresh();
    // 开关只控制标签渲染，项目归属查询不依赖显示偏好。
    scheduleProjectLookup(links);
  }

  function syncProjectNames(projects) {
    const currentNames = new Set(projects.map((project) => project.name));
    const previousSlots = state.projectSlots;
    state.projectSlots = new Map();
    // 删除后相邻文件夹会补位，位置相同不能证明项目改名。
    const shrinking = projects.length < previousSlots.size;
    if (shrinking) {
      for (const old of previousSlots.values()) {
        if (currentNames.has(old.name)) continue;
        const api = state.apiProjects.filter((entry) => entry.name === old.name);
        const key = canonicalGizmoId(old.key) ? old.key : api.length === 1 ? api[0].key : old.key;
        state.pendingProjectChecks.set(key, { name: old.name, key });
      }
      if (state.pendingProjectChecks.size) scheduleProjectCheck();
    }
    for (const project of projects) {
      const path = projectPath(project.link);
      const slot = path || project.key.replace(/^(folder:\d+):.*$/, '$1');
      const previous = shrinking ? null : state.projectRows.get(project.link) || previousSlots.get(slot);
      const nextKey = path || project.key;
      if (previous && previous.name !== project.name && !currentNames.has(previous.name)) {
        const oldColor = state.projectColors.get(previous.name.trim().normalize('NFKC').toLocaleLowerCase());
        if (oldColor !== undefined) {
          state.projectColors.set(project.name.trim().normalize('NFKC').toLocaleLowerCase(), oldColor);
        }
        for (const [id, descriptor] of state.projectById) {
          if (descriptor.key === previous.key || descriptor.name === previous.name) {
            state.projectById.set(id, { name: project.name, key: nextKey });
          }
        }
      }
      const snapshot = { name: project.name, key: nextKey };
      state.projectRows.set(project.link, snapshot);
      state.projectSlots.set(slot, snapshot);
    }
  }

  function scheduleProjectCheck(attempt = 0) {
    clearTimeout(state.projectCheckTimer);
    state.projectCheckTimer = setTimeout(async () => {
      const pending = [...state.pendingProjectChecks.values()];
      state.pendingProjectChecks.clear();
      const visible = sidebarProjects();
      const missing = pending.filter((old) => !visible.some((p) =>
        p.name === old.name || projectPath(p.link) === old.key));
      if (!missing.length) return;
      try {
        // 等待删除前已发出的查询完成，避免旧响应覆盖新结果。
        await Promise.all([state.apiProjectsPromise, state.projectLookupPromise]);
        const fresh = await fetchApiProjects({ force: true, requireComplete: true });
        if (!fresh) return;
        const removed = missing.filter((old) => !fresh.some((p) =>
          p.key === old.key || p.name === old.name));
        const retry = new Set(missing.filter((old) => !removed.includes(old)));
        if (removed.length) {
          const affected = new Map([...state.projectById].filter(([, project]) =>
            removed.some((old) => old.key === project.key || old.name === project.name)));
          if (affected.size) {
            const live = await fetchAllConversations(() => {}, undefined, true);
            const stale = new Set();
            for (const [id, previous] of affected) {
              if (state.projectById.get(id)?.key !== previous.key || state.hiddenIds.has(id)) continue;
              const source = removed.find((old) => old.key === previous.key || old.name === previous.name);
              if (live.get(id) && (source.key === '/g/' + live.get(id) ||
                  !fresh.some((p) => p.gizmoId === live.get(id)))) {
                retry.add(source);
                continue;
              }
              state.projectById.delete(id);
              state.movedIds.delete(id);
              if (live.has(id)) {
                const destination = fresh.find((p) => p.gizmoId === live.get(id));
                if (destination) state.projectById.set(id, { name: destination.name, key: destination.key });
                continue;
              }
              stale.add(id);
              state.hiddenIds.add(id);
              state.selected.delete(id);
              state.knownAllIds?.delete(id);
            }
            pruneStarredIds(stale);
          }
          scheduleDecorate();
        }
        // 项目列表可能稍晚于页面更新。
        if (!attempt) {
          for (const old of retry) state.pendingProjectChecks.set(old.key, old);
          if (state.pendingProjectChecks.size) scheduleProjectCheck(1);
        }
      } catch {
        // 列表不完整或无权读取时保留对话。
      }
    }, attempt ? 2000 : 500);
  }

  function cleanHeadingText(node) {
    if (node.children?.length && node.querySelector('.sr-only, [aria-hidden="true"]')) {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('.sr-only, [aria-hidden="true"]').forEach((el) => el.remove());
      return (copy.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return (node.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function findSectionHeadings(root) {
    const candidates = [...root.querySelectorAll(HEADING_SELECTOR)]
      .filter((node) => {
        if (node.closest('.gbm-starred-section')) return false;
        if (node.children.length > 4) return false;
        const text = cleanHeadingText(node);
        if (!text || text.length > 40) return false;
        return !node.closest(SELECTOR) && !node.querySelector(SELECTOR);
      });
    const matched = candidates.filter((node) => {
      const text = cleanHeadingText(node);
      return RECENT_HEADING_RE.test(text) || PROJECT_HEADING_RE.test(text) || OTHER_HEADING_RE.test(text);
    });
    const leaves = matched.filter((node) => !matched.some((other) => other !== node && node.contains(other)));
    const result = leaves.map((node) => {
      const text = cleanHeadingText(node);
      const section = RECENT_HEADING_RE.test(text) ? 'recent'
        : PROJECT_HEADING_RE.test(text) ? 'projects' : 'other';
      return { node, section };
    });

    // 如果网页版把“最近聊天”改成了未知文案，尝试通过与“项目”标题同构的后续分组标题识别。
    if (!result.some((item) => item.section === 'recent')) {
      const projHeading = result.find((item) => item.section === 'projects')?.node;
      if (projHeading) {
        const projHasSvg = Boolean(projHeading.querySelector('svg'));
        const isSemanticHeading = (node) => /^H[1-6]$/.test(node.tagName) || node.getAttribute('role') === 'heading';
        const isPeerCandidate = (node) => {
          if (node === projHeading || node.contains(projHeading) || projHeading.contains(node)) return false;
          if (!(projHeading.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
          if (node.closest('[class*="folder-row"], [data-sidebar-item="true"], [data-marquee-content="true"]') ||
              node.querySelector('[data-marquee-content="true"]')) return false;
          const text = cleanHeadingText(node);
          if (!text || text.length > 24 || PROJECT_HEADING_RE.test(text) || OTHER_HEADING_RE.test(text)) return false;
          if (/^(新建项目|New project|Create project|查看更多|Show more|See more|所有项目|All projects)$/i.test(text)) return false;
          return true;
        };
        const peer = candidates.find((node) =>
          isPeerCandidate(node) &&
          node.tagName === projHeading.tagName &&
          (node.className || '') === (projHeading.className || '') &&
          Boolean(node.querySelector('svg')) === projHasSvg
        ) || (isSemanticHeading(projHeading)
          ? candidates.find((node) => isPeerCandidate(node) && isSemanticHeading(node))
          : null);
        if (peer) result.push({ node: peer, section: 'recent' });
      }
    }
    return result;
  }

  function findProjectsContainer(root, projects, headings, links) {
    if (!links.length) return null;
    const projHeading = headings.find((item) => item.section === 'projects')?.node || null;
    const recentHeadings = headings.filter((item) => item.section === 'recent').map((item) => item.node);
    const anchors = [
      ...(projHeading && root.contains(projHeading) ? [projHeading] : []),
      ...projects.map((p) => p.link).filter((node) => node && root.contains(node))
    ];
    if (!anchors.length) return null;
    const anchor = anchors[0];
    const lastLink = links[links.length - 1];
    let common = lastLink.parentElement;
    while (common && common !== root && !anchors.every((node) => common.contains(node))) {
      common = common.parentElement;
    }
    if (!common || !root.contains(common)) common = root;
    let candidate = anchor;
    while (candidate && candidate.parentElement && candidate.parentElement !== common) {
      candidate = candidate.parentElement;
    }
    if (!candidate || candidate === common || candidate === root || candidate === projHeading) return null;
    if (!anchors.every((node) => candidate.contains(node))) return null;
    if (recentHeadings.some((node) => candidate.contains(node))) return null;
    if (candidate.contains(lastLink)) return null;
    const isSingleRow = projects.length === 1 && !projHeading &&
      (candidate === projects[0].link || candidate.matches('[data-sidebar-item="true"], [class*="folder-row"]'));
    if (isSingleRow) return null;
    if (projects.length <= 1 &&
        !candidate.querySelector(SELECTOR) &&
        !candidate.matches('[class*="expando"], section, aside, [role="region"]')) {
      return null;
    }
    return candidate;
  }

  function projectAssignments(links, projects) {
    const root = state.sidebar || document;
    const events = projects.filter((project) => project.link && root.contains(project.link))
      .map((project) => ({ node: project.link, project }));
    const headings = findSectionHeadings(root);
    headings.forEach((item) => events.push(item));
    const recentContainers = new Set();
    for (const { node, section } of headings) {
      if (section !== 'recent') continue;
      for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
        if (headings.some((heading) => heading.section === 'projects' && parent.contains(heading.node))) break;
        if (parent.matches('section, aside, [role="region"], [class*="sidebar-expando"]')) {
          recentContainers.add(parent);
          break;
        }
      }
    }
    links.forEach((link) => events.push({ node: link, link }));
    events.sort((a, b) => {
      if (a.node === b.node) return 0;
      const pos = a.node.compareDocumentPosition(b.node);
      if (pos & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY)) return -1;
      if (pos & (Node.DOCUMENT_POSITION_PRECEDING | Node.DOCUMENT_POSITION_CONTAINS)) return 1;
      return 0;
    });
    const historyEl = root.matches('#history, [data-testid="history"], [data-testid*="chat-history"]')
      ? root
      : root.querySelector('#history, [data-testid="history"], [data-testid*="chat-history"]');
    const hasIsolatedHistory = Boolean(historyEl &&
      !projects.some((project) => project.link && historyEl.contains(project.link)) &&
      !headings.some((item) => item.section === 'projects' && historyEl.contains(item.node)));
    const projectsContainer = findProjectsContainer(root, projects, headings, links);
    const recentHeadings = headings.filter(({ section }) => section === 'recent');
    const projectHeadings = headings.filter(({ section }) => section === 'projects');
    const hasRecentBoundary = recentHeadings.length > 0 ||
      hasIsolatedHistory || Boolean(projectsContainer);
    const assignments = new Map();
    const folderLinks = new Set();
    let active = null;
    let inProjectsSection = false;
    let inRecentSection = false;
    for (const event of events) {
      if (event.link) {
        const isHistoryLink = hasIsolatedHistory && historyEl.contains(event.link);
        const outsideProjects = Boolean(projectsContainer && !projectsContainer.contains(event.link));
        const isRecentLink = inRecentSection ||
          [...recentContainers].some((section) => section.contains(event.link));
        const inFolder = !isRecentLink && !isHistoryLink && !outsideProjects &&
          (Boolean(active) || (inProjectsSection && hasRecentBoundary));
        assignments.set(event.link, inFolder ? active : null);
        // DOM 顺序可以推断归属，但在分组边界不明时不能据此隐藏标签。
        const section = event.link.closest('section, aside, [role="region"], [class*="sidebar-expando"]');
        const insideProjectSection = section && section !== root &&
          projectHeadings.some(({ node }) => section.contains(node)) &&
          !recentHeadings.some(({ node }) => section.contains(node));
        const hasFolderBoundary = projectsContainer?.contains(event.link) ||
          insideProjectSection ||
          (inProjectsSection && recentHeadings.some(({ node }) =>
            event.link.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING));
        if (inFolder && hasFolderBoundary) folderLinks.add(event.link);
      } else if (event.section) {
        active = null;
        inProjectsSection = event.section === 'projects';
        inRecentSection = event.section === 'recent';
      } else if (!inRecentSection || !headings.some((heading) => heading.section === 'projects')) {
        active = event.project;
        inProjectsSection = true;
      }
    }
    return { byLink: assignments, folderLinks, headings };
  }

  function projectForConversation(link, projects, projectByLink) {
    const path = projectPath(link);
    if (path) {
      const project = projects.find((item) => (projectPath(item.link) || item.key) === path);
      if (project) return project;
    }
    return projectByLink.get(link) || null;
  }

  function projectColor(name) {
    const key = name.trim().normalize('NFKC').toLocaleLowerCase();
    if (state.projectColors.has(key)) return state.projectColors.get(key);
    let hash = 2166136261;
    for (const character of key) {
      hash ^= character.codePointAt(0);
      hash = Math.imul(hash, 16777619);
    }
    const preferred = (hash >>> 0) % 360;
    const used = [...state.projectColors.values()];
    if (!used.length) {
      state.projectColors.set(key, preferred);
      return preferred;
    }
    const distance = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    const previous = used.at(-1);
    const candidates = Array.from({ length: 36 }, (_, index) => index * 10);
    const available = candidates.filter((hue) => !used.includes(hue));
    let best = available[0] ?? candidates[0];
    let bestScore = -Infinity;
    for (const hue of available.length ? available : candidates) {
      const score = Math.min(...used.map((other) => distance(hue, other))) +
        0.6 * distance(hue, previous) - 0.01 * distance(hue, preferred);
      if (score > bestScore) {
        best = hue;
        bestScore = score;
      }
    }
    state.projectColors.set(key, best);
    return best;
  }

  function updateProjectTag(link, project) {
    let tag = link.querySelector('.gbm-project-tag');
    if (!project) {
      tag?.remove();
      return;
    }
    const key = project.key;
    if (!tag) {
      tag = document.createElement('span');
      tag.className = 'gbm-project-tag';
      tag.setAttribute('aria-hidden', 'true');
      const anchor = link.querySelector('.gbm-star-btn') || link.querySelector('.gbm-checkbox');
      if (anchor) anchor.after(tag);
      else link.prepend(tag);
    }
    tag.title = t(`项目：${project.name}`, `Project: ${project.name}`);
    if (tag.dataset.gbmProject === key && tag.textContent === project.name) return;
    tag.dataset.gbmProject = key;
    tag.textContent = project.name;
    const hue = projectColor(project.name);
    tag.style.setProperty('--gbm-tag-h', String(hue));
    tag.style.backgroundColor = `hsl(${hue} 70% 56% / 0.14)`;
    tag.style.removeProperty('color');
    tag.style.removeProperty('border-color');
  }

  function normalizeConversationHref(link) {
    try {
      const url = new URL(link.href, ORIGIN);
      return url.pathname || `/c/${encodeURIComponent(conversationId(link))}`;
    } catch {
      return `/c/${encodeURIComponent(conversationId(link))}`;
    }
  }

  function normalizeStarredMap(raw) {
    const map = new Map();
    if (!raw || typeof raw !== 'object') return map;
    for (const [key, entry] of Object.entries(raw)) {
      if (!entry || typeof entry !== 'object') continue;
      const id = typeof entry.id === 'string' && entry.id ? entry.id : key;
      if (!id) continue;
      const title = typeof entry.title === 'string' && entry.title.trim()
        ? entry.title.trim()
        : 'Untitled conversation';
      const href = typeof entry.href === 'string' && entry.href.startsWith('/')
        ? entry.href
        : `/c/${encodeURIComponent(id)}`;
      const starredAt = Number.isFinite(entry.starredAt) ? entry.starredAt : 0;
      map.set(id, { id, title, href, starredAt });
    }
    return map;
  }

  function serializeStarredMap() {
    const payload = {};
    for (const [id, entry] of state.starred) {
      payload[id] = entry;
    }
    return payload;
  }

  function writeLocalStarredCache(payload) {
    try {
      localStorage.setItem(STARRED_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // 忽略受限环境下的 localStorage 写入失败。
    }
  }

  function readLocalStarredCache() {
    try {
      const raw = localStorage.getItem(STARRED_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  function persistStarred() {
    const payload = serializeStarredMap();
    writeLocalStarredCache(payload);
    const storage = globalThis.chrome?.storage?.local;
    if (!storage?.set) return;
    storage.set({ starredConversations: payload }).catch(() => {});
  }

  function syncStarredMetadata(links) {
    if (!state.starred.size) return;
    let dirty = false;
    for (const link of links) {
      const id = conversationId(link);
      const entry = state.starred.get(id);
      if (!entry || state.hiddenIds.has(id)) continue;
      const nextTitle = titleOf(link);
      const nextHref = normalizeConversationHref(link);
      if (nextTitle && nextTitle !== 'Untitled conversation' && entry.title !== nextTitle) {
        entry.title = nextTitle;
        dirty = true;
      }
      if (nextHref && entry.href !== nextHref) {
        entry.href = nextHref;
        dirty = true;
      }
    }
    if (dirty) persistStarred();
  }

  function pruneStarredIds(ids) {
    let removed = false;
    for (const id of ids) {
      if (state.starred.delete(id)) removed = true;
    }
    if (removed) {
      state.starredTouched = true;
      persistStarred();
    }
  }

  function toggleStar(id, link) {
    if (!id) return;
    state.starredTouched = true;
    if (state.starred.has(id)) {
      state.starred.delete(id);
    } else {
      const resolvedLink = link?.isConnected ? link : findConversationLink(id);
      state.starred.set(id, {
        id,
        title: resolvedLink ? titleOf(resolvedLink) : 'Untitled conversation',
        href: resolvedLink ? normalizeConversationHref(resolvedLink) : `/c/${encodeURIComponent(id)}`,
        starredAt: Date.now()
      });
    }
    persistStarred();
    allConversationLinks().forEach((itemLink) => {
      if (conversationId(itemLink) === id) updateStarButton(itemLink, id);
    });
    renderStarredSection();
  }

  function updateStarButton(link, id) {
    let button = link.querySelector('.gbm-star-btn');
    if (!enableStarred) {
      button?.remove();
      return;
    }
    const starred = state.starred.has(id);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'gbm-star-btn';
      button.innerHTML = STAR_ICON_SVG;
      button.addEventListener('pointerdown', (event) => event.stopPropagation());
      button.addEventListener('mousedown', (event) => event.stopPropagation());
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleStar(conversationId(link), link);
      });
      const box = link.querySelector('.gbm-checkbox');
      if (box) box.after(button);
      else link.prepend(button);
    }
    const label = starred ? t('取消标星', 'Remove star') : t('标星此对话', 'Star this conversation');
    button.classList.toggle('gbm-star-btn--active', starred);
    button.setAttribute('aria-pressed', starred ? 'true' : 'false');
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  function currentConversationId() {
    const match = window.location.pathname.match(/\/c\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function findStarredMountPoint(root, headings, projects, links) {
    const anchors = [
      ...headings.filter((item) => item.section === 'projects' || item.section === 'recent').map((item) => item.node),
      ...projects.map((item) => item.link),
      ...links.slice(0, 1)
    ].filter((node) => node && root.contains(node) && !node.closest('.gbm-starred-section'));
    if (!anchors.length) return null;
    anchors.sort((a, b) => {
      if (a === b) return 0;
      const pos = a.compareDocumentPosition(b);
      if (pos & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY)) return -1;
      if (pos & (Node.DOCUMENT_POSITION_PRECEDING | Node.DOCUMENT_POSITION_CONTAINS)) return 1;
      return 0;
    });
    let target = anchors[0];
    if (target.matches(SELECTOR)) target = conversationRow(target);
    for (let node = target.parentElement; node && node !== root; node = node.parentElement) {
      if (node.matches('section, aside, [role="region"], [class*="sidebar-expando"], #history, [data-testid="history"], [data-testid*="chat-history"]')) {
        target = node;
        break;
      }
    }
    if (target.parentElement && target.parentElement !== root &&
        target.parentElement.children.length === 1 &&
        !target.parentElement.querySelector(SELECTOR)) {
      target = target.parentElement;
    }
    return target;
  }

  function renderStarredSection(headings, projects, links) {
    if (!enableStarred) {
      state.starredSection?.remove();
      state.starredSection = null;
      state.starredSignature = '';
      return;
    }
    const root = state.sidebar;
    if (!root?.isConnected) return;

    const visibleItems = [...state.starred.values()]
      .filter((entry) => !state.hiddenIds.has(entry.id))
      .sort((a, b) => (b.starredAt - a.starredAt) || a.title.localeCompare(b.title));
    const activeId = currentConversationId();
    const signature = JSON.stringify([
      language,
      state.starredCollapsed,
      activeId,
      visibleItems.map((item) => {
        const proj = state.projectById.get(item.id);
        return [item.id, item.title, item.href, proj?.name || '', proj ? projectColor(proj.name) : -1];
      })
    ]);

    const resolvedHeadings = headings || findSectionHeadings(root);
    const resolvedProjects = projects || sidebarProjects();
    const resolvedLinks = links || allConversationLinks();
    const mountTarget = findStarredMountPoint(root, resolvedHeadings, resolvedProjects, resolvedLinks);

    let section = state.starredSection;
    if (!section) {
      section = document.createElement('div');
      section.className = 'gbm-starred-section';
      section.dataset.gbmUi = 'starred';
      state.starredSection = section;
    }

    if (mountTarget && mountTarget.parentNode) {
      if (section.nextElementSibling !== mountTarget) {
        mountTarget.before(section);
      }
    } else if (section.parentNode !== root) {
      root.prepend(section);
    }

    if (state.starredSignature === signature && section.childElementCount > 0) return;
    state.starredSignature = signature;

    section.classList.toggle('gbm-starred-section--collapsed', state.starredCollapsed);
    const header = document.createElement('button');
    header.type = 'button';
    header.className = 'gbm-starred-section__header';
    header.setAttribute('aria-expanded', state.starredCollapsed ? 'false' : 'true');
    header.innerHTML = `<span class="gbm-starred-section__icon">${STAR_ICON_SVG}</span><span class="gbm-starred-section__title"></span><span class="gbm-starred-section__count"></span>${CHEVRON_ICON_SVG}`;
    header.querySelector('.gbm-starred-section__title').textContent = t('已标星', 'Starred');
    header.querySelector('.gbm-starred-section__count').textContent = String(visibleItems.length);
    header.addEventListener('click', () => {
      state.starredCollapsed = !state.starredCollapsed;
      touchedSettingKeys.add('starredCollapsed');
      persistSettingsPatch({ starredCollapsed: state.starredCollapsed });
      renderStarredSection();
    });

    const list = document.createElement('div');
    list.className = 'gbm-starred-section__list';
    if (!visibleItems.length) {
      const empty = document.createElement('div');
      empty.className = 'gbm-starred-section__empty';
      empty.textContent = t('点击对话旁的星标即可收藏到这里', 'Click the star beside any chat to pin it here');
      list.appendChild(empty);
    } else {
      for (const entry of visibleItems) {
        const row = document.createElement('div');
        row.className = 'gbm-starred-item';
        if (activeId && entry.id === activeId) row.classList.add('gbm-starred-item--active');

        const unstar = document.createElement('button');
        unstar.type = 'button';
        unstar.className = 'gbm-starred-item__unstar';
        unstar.innerHTML = STAR_ICON_SVG;
        const unstarLabel = t('取消标星', 'Remove star');
        unstar.title = unstarLabel;
        unstar.setAttribute('aria-label', unstarLabel);
        unstar.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          toggleStar(entry.id);
        });

        const anchor = document.createElement('a');
        anchor.className = 'gbm-starred-item__link';
        anchor.href = entry.href;
        anchor.title = entry.title;
        anchor.addEventListener('click', (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          const live = findConversationLink(entry.id);
          if (live && live.isConnected) {
            event.preventDefault();
            live.click();
          }
        });

        const project = state.projectById.get(entry.id);
        if (project) {
          const tag = document.createElement('span');
          tag.className = 'gbm-project-tag';
          tag.setAttribute('aria-hidden', 'true');
          tag.textContent = project.name;
          const hue = projectColor(project.name);
          tag.style.setProperty('--gbm-tag-h', String(hue));
          tag.style.backgroundColor = `hsl(${hue} 70% 56% / 0.14)`;
          anchor.appendChild(tag);
        }

        const title = document.createElement('span');
        title.className = 'gbm-starred-item__title';
        title.textContent = entry.title;
        anchor.appendChild(title);

        row.append(unstar, anchor);
        list.appendChild(row);
      }
    }

    section.replaceChildren(header, list);
  }

  function scheduleProjectLookup(targetLinks) {
    const missing = [...targetLinks].map(conversationId)
      .filter((id) => !state.projectById.has(id) && !state.hiddenIds.has(id));
    if (!missing.length || state.projectLookupUnavailable || state.projectLookupTimer || state.projectLookupPromise) return;
    const hasFreshMissing = missing.some((id) => !state.checkedProjectIds.has(id));
    const cooldown = hasFreshMissing ? 15000 : 600000;
    if (state.projectLookupAt && Date.now() - state.projectLookupAt < cooldown) return;
    state.projectLookupTimer = setTimeout(() => {
      state.projectLookupTimer = null;
      state.projectLookupAt = Date.now();
      const missingSet = new Set(missing);
      missing.forEach((id) => state.checkedProjectIds.add(id));
      state.projectLookupPromise = loadProjectMemberships(missingSet)
        .catch((error) => {
          // 仅在 401/403 或明确拒绝访问时本页停止重试；偶发异常保留后续重试能力。
          if (!error?.status || error.status === 401 || error.status === 403) {
            state.projectLookupUnavailable = true;
          }
        })
        .finally(() => {
          state.projectLookupPromise = null;
          scheduleDecorate();
        });
    }, 800);
  }

  function extractApiProject(item) {
    const gizmo = item?.gizmo?.gizmo || item?.gizmo || item;
    const rawId = gizmo?.id || item?.project_id || item?.id;
    const id = canonicalGizmoId(rawId) || (typeof rawId === 'string' && rawId.startsWith('g-p-') ? rawId : null);
    const name = (gizmo?.display?.name || gizmo?.name || gizmo?.title || item?.display?.name || item?.name || item?.title || '').replace(/\s+/g, ' ').trim();
    if (!id || !name) return null;
    const rawConversations = item?.gizmo?.conversations || item?.conversations || item?.gizmo?.threads || item?.threads;
    const conversations = Array.isArray(rawConversations) ? { items: rawConversations } : rawConversations;
    return { id, gizmo, name, conversations };
  }

  async function loadProjectMemberships(missing) {
    if (!await getAccessToken()) return;
    const uiProjects = sidebarProjects();
    const projects = [];
    const apiProjects = [];
    const descriptorByGizmoId = new Map();
    for (const uiProject of uiProjects) {
      const uiPath = projectPath(uiProject.link);
      const gizmoId = uiProject.gizmoId || canonicalGizmoId(uiPath || uiProject.key);
      if (gizmoId && !descriptorByGizmoId.has(gizmoId)) {
        descriptorByGizmoId.set(gizmoId, { name: uiProject.name, key: uiPath || `/g/${gizmoId}` });
      }
    }
    const seenApiIds = new Set();
    const cursors = new Set();
    let cursor = null;
    for (let pageNumber = 0; pageNumber < 8; pageNumber += 1) {
      const url = new URL(`${ORIGIN}/backend-api/gizmos/snorlax/sidebar`);
      url.searchParams.set('owned_only', 'false');
      url.searchParams.set('conversations_per_gizmo', '20');
      if (cursor) url.searchParams.set('cursor', cursor);
      let page;
      try {
        page = await readProjectJson(url);
      } catch (error) {
        if (!error?.status || error.status === 401 || error.status === 403) {
          state.projectLookupUnavailable = true;
        }
        // 项目列表不可用时，仍可用侧栏已有的项目 ID 匹配对话列表。
        break;
      }
      if (!Array.isArray(page.items)) break;
      for (const item of page.items) {
        const parsed = extractApiProject(item);
        if (!parsed) continue;
        const { id, gizmo, name, conversations } = parsed;
        if (!seenApiIds.has(id)) {
          seenApiIds.add(id);
          apiProjects.push({ id, gizmoId: id, name, key: `/g/${id}`, link: null });
          projectColor(name);
        }
        const match = uiProjects.find((project) => projectPath(project.link) === `/g/${id}`) ||
          uiProjects.find((project) => project.name === name);
        const descriptor = { name, key: match ? projectPath(match.link) || match.key : `/g/${id}` };
        descriptorByGizmoId.set(id, descriptor);
        const hasMoreCursor = typeof conversations?.cursor === 'string' && conversations.cursor.length > 0;
        projects.push({
          id,
          descriptor,
          cursor: hasMoreCursor ? conversations.cursor : '0',
          needsFetch: (!conversations?.items?.length && gizmo.num_interactions !== 0) || hasMoreCursor
        });
        addProjectConversations(conversations?.items, descriptor, missing);
      }
      if (!page.cursor || cursors.has(page.cursor)) break;
      cursors.add(page.cursor);
      cursor = page.cursor;
    }
    if (apiProjects.length) {
      state.apiProjects = apiProjects;
      state.apiProjectsAt = Date.now();
    }

    // 仅在侧栏接口没有嵌入对话或仍有下一页时补读，避免为所有项目重复发请求。
    let requests = 0;
    for (const project of projects) {
      if (!missing.size || requests >= 12) break;
      if (!project.needsFetch) continue;
      const url = new URL(`${ORIGIN}/backend-api/gizmos/${encodeURIComponent(project.id)}/conversations`);
      url.searchParams.set('cursor', project.cursor || '0');
      try {
        const page = await readProjectJson(url);
        addProjectConversations(page.items, project.descriptor, missing);
      } catch (error) {
        if (!error?.status || error.status === 401 || error.status === 403) {
          state.projectLookupUnavailable = true;
        }
        break;
      }
      requests += 1;
    }

    // 双源补全：如果仍有未匹配到项目的最近对话，单次拉取最近对话列表中的 gizmo_id 直接匹配项目字典。
    if (missing.size && descriptorByGizmoId.size) {
      try {
        const url = new URL(`${ORIGIN}/backend-api/conversations`);
        url.searchParams.set('offset', '0');
        url.searchParams.set('limit', String(LIST_PAGE_SIZE));
        url.searchParams.set('order', 'updated');
        url.searchParams.set('is_archived', 'false');
        const page = await readProjectJson(url);
        if (Array.isArray(page.items)) {
          for (const item of page.items) {
            const convId = typeof item?.id === 'string' ? item.id
              : typeof item?.conversation_id === 'string' ? item.conversation_id : null;
            if (!convId || state.hiddenIds.has(convId) || state.movedIds.has(convId)) continue;
            const rawGizmo = item.gizmo_id || item.conversation_template_id || item.project_id;
            const gizmoId = typeof rawGizmo === 'string'
              ? (descriptorByGizmoId.has(rawGizmo) ? rawGizmo : canonicalGizmoId(rawGizmo))
              : null;
            const descriptor = gizmoId ? descriptorByGizmoId.get(gizmoId) : null;
            if (!descriptor) continue;
            state.projectById.set(convId, descriptor);
            missing.delete(convId);
          }
        }
      } catch {
        // 可选补全接口失败时静默忽略，不影响已有识别结果。
      }
    }
  }

  async function fetchApiProjects({ force = false, requireComplete = false } = {}) {
    if (!force && state.apiProjects.length && Date.now() - state.apiProjectsAt < 60000) {
      return state.apiProjects;
    }
    if (state.apiProjectsPromise) {
      if (!requireComplete) return (await state.apiProjectsPromise) ?? state.apiProjects;
      await state.apiProjectsPromise;
    }
    state.apiProjectsPromise = (async () => {
      try {
        if (!await getAccessToken()) return requireComplete ? null : state.apiProjects;
        const collected = [];
        const seen = new Set();
        const cursors = new Set();
        let cursor = null;
        for (let pageNumber = 0; pageNumber < 8; pageNumber += 1) {
          const url = new URL(`${ORIGIN}/backend-api/gizmos/snorlax/sidebar`);
          url.searchParams.set('owned_only', 'false');
          url.searchParams.set('conversations_per_gizmo', '1');
          if (cursor) url.searchParams.set('cursor', cursor);
          const page = await readProjectJson(url);
          if (!Array.isArray(page.items)) return requireComplete ? null : state.apiProjects;
          for (const item of page.items) {
            const parsed = extractApiProject(item);
            if (!parsed && requireComplete) return null;
            if (!parsed || seen.has(parsed.id)) continue;
            seen.add(parsed.id);
            const entry = { id: parsed.id, gizmoId: parsed.id, name: parsed.name, key: `/g/${parsed.id}`, link: null };
            collected.push(entry);
            projectColor(parsed.name);
            addProjectConversations(parsed.conversations?.items, { name: parsed.name, key: entry.key }, new Set());
          }
          if (!page.cursor) {
            cursor = null;
            break;
          }
          if (cursors.has(page.cursor)) break;
          cursors.add(page.cursor);
          cursor = page.cursor;
        }
        if (requireComplete && cursor) return null;
        if (collected.length || requireComplete) {
          state.apiProjects = collected;
          state.apiProjectsAt = Date.now();
        }
      } catch {
        if (requireComplete) return null;
      }
      return state.apiProjects;
    })().finally(() => {
      state.apiProjectsPromise = null;
    });
    return state.apiProjectsPromise;
  }

  function mergeProjects(domProjects, apiProjects) {
    const merged = [];
    const byPath = new Map();
    const byName = new Map();
    const normalize = (name) => name.trim().normalize('NFKC').toLocaleLowerCase();
    for (const item of domProjects) {
      const path = projectPath(item.link);
      const gizmoId = item.gizmoId || (path?.startsWith('/g/g-p-') ? path.slice(3) : null);
      const entry = { ...item, gizmoId };
      merged.push(entry);
      if (path) byPath.set(path, entry);
      const name = normalize(entry.name);
      byName.set(name, byName.has(name) ? null : entry);
    }
    const nameCounts = new Map();
    for (const item of apiProjects) {
      const name = normalize(item.name);
      nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
    }
    for (const item of apiProjects) {
      const path = item.key?.startsWith('/g/g-p-') ? item.key : null;
      const norm = normalize(item.name);
      const candidate = byName.get(norm);
      const existing = (path && byPath.get(path)) ||
        (candidate && !candidate.gizmoId && nameCounts.get(norm) === 1
          ? candidate : null);
      if (existing) {
        if (!existing.gizmoId && item.gizmoId) existing.gizmoId = item.gizmoId;
        if (!existing.key?.startsWith('/g/g-p-') && path) existing.key = path;
      } else {
        const entry = { ...item };
        merged.push(entry);
        if (path) byPath.set(path, entry);
      }
    }
    return merged;
  }

  function addProjectConversations(items, descriptor, missing) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const id = typeof item?.id === 'string' ? item.id
        : typeof item?.conversation_id === 'string' ? item.conversation_id : null;
      if (!id || state.hiddenIds.has(id) || state.movedIds.has(id)) continue;
      state.projectById.set(id, descriptor);
      missing.delete(id);
    }
  }

  async function readProjectJson(url) {
    let token = await getAccessToken();
    if (!token) throw new Error('登录会话不可用');
    let response = await request(token);
    if (response.status === 401) {
      state.accessToken = null;
      token = await getAccessToken();
      if (!token) throw new Error(t('登录会话已失效', 'The ChatGPT session has expired'));
      response = await request(token);
    }
    if (!response.ok) {
      const error = new Error(`项目列表 HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return response.json();

    function request(accessToken) {
      return fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' }
      });
    }
  }

  function refresh() {
    const count = state.selected.size;
    const toolbar = ensureToolbar();
    toolbar.classList.toggle('gbm-toolbar--visible', count > 0 || Boolean(toolbar.querySelector('.gbm-status').textContent));
    toolbar.querySelector('.gbm-count').textContent = t(`已选择 ${count} 项`, `Selected ${count}`);
    const boxes = getConversationLinks().map((link) => link.querySelector('.gbm-checkbox')).filter(Boolean);
    boxes.forEach((box) => {
      const link = box.closest('a');
      const selected = state.selected.has(conversationId(link));
      box.checked = selected;
      link.classList.toggle('gbm-selected', selected);
      const row = conversationRow(link);
      if (row) row.classList.toggle('gbm-selected-row', selected);
    });
    const selectAll = toolbar.querySelector('[data-gbm-select-all]');
    const allSelected = state.knownAllIds !== null && state.knownAllIds.size > 0 &&
      [...state.knownAllIds].every((id) => state.selected.has(id));
    selectAll.checked = allSelected;
    selectAll.indeterminate = count > 0 && !allSelected;
  }

  function clearSelection() {
    state.selectController?.abort();
    state.selected.clear();
    state.knownAllIds = null;
    setStatus('');
    refresh();
  }

  function hideConversation(id) {
    state.hiddenIds.add(id);
    state.projectById.delete(id);
    state.movedIds.delete(id);
    state.knownAllIds?.delete(id);
    allConversationLinks().filter((link) => conversationId(link) === id).forEach((link) => {
      conversationRow(link).classList.add('gbm-hidden');
    });
    renderStarredSection();
  }

  function selectedItems() {
    return [...state.selected.values()];
  }

  async function selectAllConversations() {
    if (state.busy) return;
    state.busy = true;
    const controller = new AbortController();
    state.selectController = controller;
    const checkbox = ensureToolbar().querySelector('[data-gbm-select-all]');
    checkbox.disabled = true;
    setStatus(t('正在读取全部未归档对话…', 'Loading all unarchived conversations…'));
    try {
      const all = await fetchAllConversations((loaded, total) => {
        setStatus(t(`正在读取对话：${loaded}${total === null ? '' : `/${total}`}`, `Loading conversations: ${loaded}${total === null ? '' : `/${total}`}`));
      }, controller.signal);
      if (controller.signal.aborted) return;
      const ids = new Set(all.keys());
      state.knownAllIds = ids;
      state.selected = all;
      setStatus(t(`已选择全部 ${ids.size} 个未归档对话`, `Selected all ${ids.size} unarchived conversations`));
    } catch (error) {
      if (error.name !== 'AbortError') {
        const message = t(`全选失败：${error.message}`, `Could not select all: ${error.message}`);
        setStatus(message);
        notify(message);
      }
    } finally {
      state.busy = false;
      state.selectController = null;
      checkbox.disabled = false;
      refresh();
    }
  }

  async function fetchAllConversations(onProgress, signal, idsOnly = false) {
    const conversations = new Map();
    let offset = 0;
    while (true) {
      const url = new URL(`${ORIGIN}/backend-api/conversations`);
      url.searchParams.set('offset', String(offset));
      url.searchParams.set('limit', String(LIST_PAGE_SIZE));
      url.searchParams.set('order', 'updated');
      url.searchParams.set('is_archived', 'false');
      let token = await getAccessToken();
      if (!token) throw new Error(t('无法获取 ChatGPT 登录会话', 'Could not get the ChatGPT session'));
      let response = await fetch(url, {
        cache: 'no-store',
        credentials: 'include',
        signal,
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
      });
      if (response.status === 401) {
        state.accessToken = null;
        token = await getAccessToken();
        if (!token) throw new Error(t('登录会话已失效', 'The ChatGPT session has expired'));
        response = await fetch(url, {
          credentials: 'include',
          signal,
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
        });
      }
      if (!response.ok) throw new Error(t(`列表请求 HTTP ${response.status}`, `Conversation list request returned HTTP ${response.status}`));
      const page = await response.json();
      if (!Array.isArray(page.items)) throw new Error(t('对话列表格式发生变化', 'The conversation list format changed'));
      for (const item of page.items) {
        if (idsOnly) {
          const id = item?.id || item?.conversation_id;
          if (typeof id !== 'string' || !id || conversations.has(id)) throw new Error('Incomplete conversation list');
          conversations.set(id, item.gizmo_id || item.project_id || null);
          continue;
        }
        if (typeof item.id !== 'string' || state.hiddenIds.has(item.id)) continue;
        const link = findConversationLink(item.id);
        conversations.set(item.id, {
          id: item.id,
          title: item.title || (link ? titleOf(link) : 'Untitled conversation'),
          link,
          url: `${ORIGIN}/c/${encodeURIComponent(item.id)}`
        });
      }
      const total = Number.isFinite(page.total) ? page.total : null;
      if (idsOnly && total === null && (page.has_more || page.cursor) && !page.items.length) throw new Error('Incomplete list');
      offset += page.items.length;
      onProgress(conversations.size, total);
      if (page.items.length === 0) {
        if (total !== null && offset < total) throw new Error(t(`只读取到 ${offset}/${total} 个对话`, `Only loaded ${offset}/${total} conversations`));
        break;
      }
      if (idsOnly && (page.has_more || page.cursor)) continue;
      if (total !== null ? offset >= total : page.items.length < LIST_PAGE_SIZE) break;
    }
    return conversations;
  }

  function download(filename, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSelected() {
    const data = selectedItems().map(({ id, title, link }) => ({
      id,
      title,
      url: link?.href || `${ORIGIN}/c/${encodeURIComponent(id)}`,
      exportedAt: new Date().toISOString()
    }));
    download(`gpt-conversations-${dateStamp()}.json`, JSON.stringify(data, null, 2), 'application/json');
    notify(t(`已导出 ${data.length} 个对话`, `Exported ${data.length} conversations`));
  }

  async function runAction(action) {
    const items = selectedItems();
    if (!items.length || state.busy) return;
    if (action === 'export') return exportSelected();
    if (action === 'move' && items.some((item) => !findConversationLink(item.id))) {
      setStatus(t('移动目前只支持已显示在侧栏的对话；请缩小选择范围', 'Only conversations visible in the sidebar can be moved. Narrow your selection.'));
      return;
    }
    if (action === 'delete') {
      if (!confirm(t(`确定删除选中的 ${items.length} 个对话吗？删除后可能无法恢复。`, `Delete ${items.length} selected conversations? This may be permanent.`))) return;
      return runOptimisticDelete(items);
    }

    state.busy = true;
    let completed = 0;
    const failures = [];
    const toolbar = ensureToolbar();
    toolbar.querySelectorAll('[data-gbm-action]').forEach((button) => { button.disabled = true; });
    toolbar.querySelector('[data-gbm-select-all]').disabled = true;
    toolbar.querySelector('.gbm-close').disabled = true;
    try {
      const choice = action === 'move' ? await chooseProject() : null;
      if (action === 'move' && !choice.project) {
        setStatus(choice.reason);
        return;
      }
      const project = choice?.project;
      if (project && !project.gizmoId) {
        // 用户可能在项目列表请求完成前就选中了只有名称的文件夹。
        const matches = (await fetchApiProjects()).filter((entry) => entry.name === project.name);
        if (matches.length !== 1 || sidebarProjects().filter((entry) => entry.name === project.name).length > 1) {
          setStatus(t('无法唯一确定目标项目，请刷新后重试。所选对话保持不变。', 'Cannot identify the destination project. Refresh and retry. Selection retained.'));
          return;
        }
        project.gizmoId = matches[0].gizmoId;
      }
      const payload = project ? { gizmo_id: project.gizmoId } : { is_archived: true };
      setStatus(t(`${actionLabel(action)}中：0/${items.length}`, `${actionLabel(action)} in progress: 0/${items.length}`));
      let next = 0;
      let stopped = false;
      const worker = async () => {
        while (next < items.length && !stopped) {
          const item = items[next++];
          const result = await updateConversation(item.id, payload);
          if (result.ok) {
            completed += 1;
            clearItemSelection(item.id);
            if (action === 'archive') hideConversation(item.id);
            if (action === 'move') {
              state.movedIds.add(item.id);
              state.projectById.set(item.id, { name: project.name, key: `/g/${project.gizmoId}` });
              scheduleDecorate();
            }
          } else {
            failures.push({ id: item.id, reason: result.reason || t('无法完成操作', 'Could not complete the operation') });
            if (result.stop) stopped = true;
          }
          setStatus(t(`${actionLabel(action)}中：${completed}/${items.length}`, `${actionLabel(action)} in progress: ${completed}/${items.length}`));
        }
      };
      const concurrency = action === 'move' ? 1 : Math.min(BATCH_CONCURRENCY, items.length);
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      const failure = failures.at(-1)?.reason || '';
      const message = failure
        ? t(`${actionLabel(action)}成功 ${completed}/${items.length}；失败：${failure}`, `${actionLabel(action)}: ${completed}/${items.length} succeeded. Failure: ${failure}`)
        : t(`${actionLabel(action)}成功 ${completed}/${items.length}`, `${actionLabel(action)}: ${completed}/${items.length} succeeded`);
      setStatus(message);
      notify(message);
    } finally {
      state.busy = false;
      toolbar.querySelectorAll('[data-gbm-action]').forEach((button) => { button.disabled = false; });
      toolbar.querySelector('[data-gbm-select-all]').disabled = false;
      toolbar.querySelector('.gbm-close').disabled = false;
      renderStarredSection();
      refresh();
    }
  }

  async function runOptimisticDelete(items) {
    state.busy = true;
    const toolbar = ensureToolbar();
    toolbar.querySelectorAll('[data-gbm-action]').forEach((button) => { button.disabled = true; });
    toolbar.querySelector('[data-gbm-select-all]').disabled = true;
    toolbar.querySelector('.gbm-close').disabled = true;
    const pending = new Map(items.map((item) => [item.id, {
      item,
      project: state.projectById.get(item.id),
      known: state.knownAllIds?.has(item.id),
      rows: []
    }]));
    for (const link of allConversationLinks()) {
      const entry = pending.get(conversationId(link));
      if (!entry) continue;
      const row = conversationRow(link);
      if (!entry.rows.some((saved) => saved.row === row)) {
        entry.rows.push({ row, parent: row.parentNode, next: row.nextSibling });
      }
      row.classList.add('gbm-hidden');
    }
    for (const item of items) {
      state.hiddenIds.add(item.id);
      state.selected.delete(item.id);
      state.knownAllIds?.delete(item.id);
    }
    setStatus(t(`正在后台删除：0/${items.length}`, `Deleting in the background: 0/${items.length}`));
    renderStarredSection();
    refresh();

    let next = 0;
    let completed = 0;
    let stopped = false;
    const failures = [];
    const confirmed = new Set();
    const restore = (entry) => {
      const { item, project, known, rows } = entry;
      state.hiddenIds.delete(item.id);
      if (project) state.projectById.set(item.id, project);
      if (known) state.knownAllIds?.add(item.id);
      state.selected.set(item.id, item);
      for (const { row, parent, next: nextSibling } of rows) {
        if (!row.isConnected && parent?.isConnected) {
          parent.insertBefore(row, nextSibling?.parentNode === parent ? nextSibling : null);
        }
        row.classList.remove('gbm-hidden');
      }
      allConversationLinks().filter((link) => conversationId(link) === item.id)
        .forEach((link) => conversationRow(link).classList.remove('gbm-hidden'));
      renderStarredSection();
      refresh();
    };
    try {
      const worker = async () => {
        while (next < items.length && !stopped) {
          const item = items[next++];
          const result = await deleteConversation(item.id);
          if (result.ok) {
            completed += 1;
            confirmed.add(item.id);
            state.projectById.delete(item.id);
            state.movedIds.delete(item.id);
          } else {
            failures.push(result.reason || t('无法完成操作', 'Could not complete the operation'));
            restore(pending.get(item.id));
            if (result.stop) stopped = true;
          }
          setStatus(t(`后台删除：${completed}/${items.length}${failures.length ? `；已恢复 ${failures.length} 项` : ''}`, `Deleting: ${completed}/${items.length}${failures.length ? `. Restored ${failures.length}` : ''}`));
        }
      };
      await Promise.all(Array.from({ length: Math.min(BATCH_CONCURRENCY, items.length) }, () => worker()));
      for (const item of items.slice(next)) restore(pending.get(item.id));
      const restored = items.length - completed;
      const message = restored
        ? t(`删除成功 ${completed}/${items.length}；${restored} 项已恢复${failures.length ? `（${failures.at(-1)}）` : ''}`, `Deleted ${completed}/${items.length}. Restored ${restored}${failures.length ? ` (${failures.at(-1)})` : ''}`)
        : t(`删除成功 ${completed}/${items.length}`, `Deleted ${completed}/${items.length}`);
      setStatus(message);
      notify(message);
    } catch (error) {
      console.warn('[GPT Batch Manager] background delete interrupted', error);
      for (const entry of pending.values()) {
        if (!confirmed.has(entry.item.id)) restore(entry);
      }
      const message = t(`删除成功 ${completed}/${items.length}；其余对话已恢复（后台删除中断）`, `Deleted ${completed}/${items.length}. Deletion was interrupted and remaining conversations were restored.`);
      setStatus(message);
      notify(message);
    } finally {
      if (confirmed.size) pruneStarredIds(confirmed);
      state.busy = false;
      toolbar.querySelectorAll('[data-gbm-action]').forEach((button) => { button.disabled = false; });
      toolbar.querySelector('[data-gbm-select-all]').disabled = false;
      toolbar.querySelector('.gbm-close').disabled = false;
      renderStarredSection();
      refresh();
    }
  }

  function sidebarProjects() {
    const root = state.sidebar || document;
    const headings = findSectionHeadings(root);
    const projHeading = headings.find((item) => item.section === 'projects')?.node || null;
    const after = (node, marker) => Boolean(marker &&
      (node === marker || node.contains(marker) ||
        (marker.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)));
    // “最近”也可能排在“项目”前面；只有后面的分组标题才能结束项目区。
    const recentHeading = projHeading
      ? headings.find((item) => item.section === 'recent' && after(item.node, projHeading))?.node
      : headings.find((item) => item.section === 'recent')?.node;
    const outsideProjectSection = (node) =>
      (projHeading && !after(node, projHeading)) || after(node, recentHeading);
    const ignoredLabel = /^(项目|我的项目|Projects?|新建项目|New project|Create project|查看更多|Show more|See more|所有项目|All projects)$/i;
    const menuLabelRe = /\b(more|option|options|menu|collapse|expand|toggle)\b|更多|选项|菜单|收起|展开/i;

    const folderRows = [...root.querySelectorAll('[data-marquee-content="true"]')]
      .flatMap((title, index) => {
        if (title.closest('.gbm-starred-section') || title.closest(SELECTOR) || outsideProjectSection(title)) return [];
        let row = title.closest('[class~="group/folder-row"]');
        // 新版侧栏可能只在操作菜单上保留 folder-row 类名。
        for (let node = title.parentElement, depth = 0; !row && node && depth < 7; node = node.parentElement, depth += 1) {
          if (node.querySelector('[class*="group-hover/folder-row"]') &&
              node.querySelectorAll('[data-marquee-content="true"]').length === 1) row = node;
        }
        const name = title.textContent?.replace(/\s+/g, ' ').trim();
        // 普通 SVG 可能是新建对话的加载图标，不能据此推断它是项目文件夹。
        // 新建对话时标题会先于链接出现；对话列表项即使暂时没有链接也不是项目。
        return row && name && !row.closest('[data-sidebar-item="true"]') &&
          !row.querySelector(SELECTOR) && !row.closest('.gbm-project-picker')
          ? [{ name, link: row, key: `folder:${index}:${name}` }]
          : [];
      });
    const seen = new Set();
    const linked = [...root.querySelectorAll('a[href]')].flatMap((link) => {
      if (link.closest('.gbm-starred-section') || outsideProjectSection(link)) return [];
      const url = new URL(link.href);
      if (url.origin !== ORIGIN || !/\/(?:g\/g-p-|project\/|projects\/)/.test(url.pathname) || url.pathname.includes('/c/')) return [];
      const name = (link.innerText || link.getAttribute('aria-label') || link.title || '').replace(/\s+/g, ' ').trim();
      const gizmoId = canonicalGizmoId(url.pathname);
      const dedupeKey = gizmoId ? `/g/${gizmoId}` : url.pathname;
      if (!name || ignoredLabel.test(name) || seen.has(dedupeKey) || folderRows.some((item) => item.link.contains(link))) return [];
      seen.add(dedupeKey);
      return [{ name, link, key: dedupeKey, gizmoId }];
    });
    if (folderRows.length || linked.length) return [...folderRows, ...linked];

    // ChatGPT 有时用按钮而不是项目链接；从侧栏“项目”标题附近寻找文件夹行。
    const heading = [...root.querySelectorAll(HEADING_SELECTOR)]
      .filter((node) => !node.closest('.gbm-starred-section') && PROJECT_HEADING_RE.test(cleanHeadingText(node)) && node.offsetParent !== null)
      .sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)
      .find((node) => node.getBoundingClientRect().left < 420);
    if (!heading) return [];
    const selector = 'a, button, [role="link"], [role="button"], [data-sidebar-item="true"]';
    for (let section = heading.parentElement, depth = 0; section && depth < 8; section = section.parentElement, depth += 1) {
      const nodes = [...section.querySelectorAll(selector)].filter((node) => {
        if (node === heading || node.contains(heading) || !(heading.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
        if (after(node, recentHeading)) return false;
        if (node.closest('.gbm-starred-section')) return false;
        if (node.closest('#history, [data-testid="history"], [data-testid*="chat-history"]')) return false;
        if (node.closest('.gbm-toolbar, .gbm-project-picker') || node.closest(SELECTOR) || node.querySelector('a[href*="/c/"], .gbm-checkbox')) return false;
        if (node.closest('[data-sidebar-item="true"]')?.querySelector(SELECTOR)) return false;
        if (node.getAttribute('aria-haspopup') === 'menu') return false;
        const aria = `${node.getAttribute('aria-label') || ''} ${node.title || ''}`.trim();
        if (aria && menuLabelRe.test(aria)) return false;
        const name = (cleanHeadingText(node) || node.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
        if (!name || name.length > 80 || ignoredLabel.test(name) ||
            RECENT_HEADING_RE.test(name) || PROJECT_HEADING_RE.test(name) || OTHER_HEADING_RE.test(name)) return false;
        return Boolean(node.querySelector('svg') || /project|gizmo|folder/i.test(node.getAttribute('data-testid') || ''));
      });
      const leafNodes = nodes.filter((node) => !nodes.some((other) => other !== node && node.contains(other)));
      if (leafNodes.length) {
        const seenNames = new Set();
        return leafNodes.flatMap((link, index) => {
          const name = (link.innerText || link.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
          if (!name || seenNames.has(name)) return [];
          seenNames.add(name);
          return [{ name, link, key: projectPath(link) || `row:${index}` }];
        });
      }
      if (section === root || section.matches('[class*="expando"], aside, section, [role="region"]')) break;
    }
    return [];
  }

  function chooseProject() {
    let projects = mergeProjects(sidebarProjects(), state.apiProjects);
    return new Promise((resolve) => {
      let closed = false;
      let buttons = [];
      const overlay = document.createElement('div');
      overlay.className = 'gbm-project-picker';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-label', t('选择目标项目', 'Choose a destination project'));
      overlay.setAttribute('aria-modal', 'true');
      const panel = document.createElement('div');
      panel.className = 'gbm-project-picker__panel';
      const header = document.createElement('div');
      header.className = 'gbm-project-picker__header';
      const title = document.createElement('div');
      title.className = 'gbm-project-picker__title';
      title.textContent = t('移动到项目', 'Move to project');
      const kbd = document.createElement('span');
      kbd.className = 'gbm-project-picker__kbd';
      kbd.textContent = 'ESC';
      header.append(title, kbd);

      const searchWrap = document.createElement('div');
      searchWrap.className = 'gbm-project-picker__search-wrap';
      searchWrap.innerHTML = '<svg class="gbm-project-picker__search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
      const search = document.createElement('input');
      search.type = 'search';
      search.placeholder = t('搜索项目', 'Search projects');
      search.setAttribute('aria-label', t('搜索项目', 'Search projects'));
      searchWrap.appendChild(search);

      const list = document.createElement('div');
      list.className = 'gbm-project-picker__list';
      const footer = document.createElement('div');
      footer.className = 'gbm-project-picker__footer';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'gbm-project-picker__cancel';
      cancel.addEventListener('click', () => finish(null));
      footer.appendChild(cancel);

      function filterButtons() {
        const query = search.value.trim().toLocaleLowerCase();
        buttons.forEach(({ button, project }) => {
          button.hidden = !project.name.toLocaleLowerCase().includes(query);
        });
      }

      function renderList({ loading = false } = {}) {
        list.replaceChildren();
        buttons = [];
        if (loading && !projects.length) {
          const hint = document.createElement('p');
          hint.textContent = t('正在读取项目列表…', 'Loading projects…');
          list.appendChild(hint);
          search.disabled = true;
          cancel.textContent = t('取消', 'Cancel');
          return;
        }
        if (!projects.length) {
          const empty = document.createElement('p');
          empty.textContent = t('未识别到项目。请展开左侧“项目”列表或刷新 ChatGPT 页面后重试。', 'No projects found. Expand Projects in the sidebar or refresh ChatGPT and try again.');
          list.appendChild(empty);
          search.disabled = true;
          cancel.textContent = t('关闭', 'Close');
          return;
        }
        search.disabled = false;
        cancel.textContent = t('取消', 'Cancel');
        buttons = projects.map((project) => {
          const button = document.createElement('button');
          button.type = 'button';
          const dot = document.createElement('span');
          dot.className = 'gbm-project-dot';
          dot.style.setProperty('--gbm-tag-h', String(projectColor(project.name)));
          dot.setAttribute('aria-hidden', 'true');
          const label = document.createElement('span');
          label.textContent = project.name;
          button.append(dot, label);
          button.addEventListener('click', () => finish(project));
          list.appendChild(button);
          return { button, project };
        });
        filterButtons();
      }

      search.addEventListener('input', filterButtons);
      overlay.addEventListener('click', (event) => { if (event.target === overlay) finish(null); });
      const onKeydown = (event) => { if (event.key === 'Escape') finish(null); };
      function finish(project) {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKeydown, true);
        overlay.remove();
        resolve({ project, reason: projects.length
          ? t('已取消移动，所选对话保持不变', 'Move canceled. Conversations remain selected.')
          : t('未识别到左侧项目；请展开“项目”列表并刷新页面', 'No sidebar projects found. Expand Projects and refresh the page.') });
      }
      document.addEventListener('keydown', onKeydown, true);
      panel.append(header, searchWrap, list, footer);
      overlay.appendChild(panel);
      document.body.appendChild(overlay);

      const shouldFetch = !state.apiProjects.length || Date.now() - state.apiProjectsAt >= 60000;
      renderList({ loading: !projects.length && shouldFetch });
      if (projects.length) search.focus();
      else cancel.focus();

      if (shouldFetch) {
        void fetchApiProjects().then((apiList) => {
          if (closed) return;
          const next = mergeProjects(sidebarProjects(), apiList);
          const hadProjects = projects.length > 0;
          projects = next;
          renderList({ loading: false });
          if (!hadProjects && projects.length) search.focus();
        });
      }
    });
  }

  function canonicalGizmoId(raw) {
    if (typeof raw !== 'string') return null;
    const hex = raw.match(/(?:^|\/)(g-p-[0-9a-f]{24,})(?:-|$|\/)/i);
    if (hex) return hex[1];
    const generic = raw.match(/(?:^|\/)(g-p-[^/]+)/);
    return generic?.[1] || null;
  }

  function projectPath(node) {
    const anchor = node?.matches?.('a[href]') ? node : node?.querySelector?.('a[href*="/g/g-p-"]');
    const id = anchor?.href && canonicalGizmoId(new URL(anchor.href).pathname);
    return id ? `/g/${id}` : null;
  }

  function clearItemSelection(id) {
    state.selected.delete(id);
    state.knownAllIds?.delete(id);
    document.querySelectorAll(SELECTOR).forEach((link) => {
      if (conversationId(link) !== id) return;
      const box = link.querySelector('.gbm-checkbox');
      if (box) box.checked = false;
      link.classList.remove('gbm-selected');
      const row = conversationRow(link);
      if (row) row.classList.remove('gbm-selected-row');
    });
    refresh();
  }

  async function deleteConversation(id) {
    return sendConversationRequest(`${ORIGIN}/backend-api/conversation/id/${encodeURIComponent(id)}`, 'DELETE');
  }

  async function updateConversation(id, payload) {
    return sendConversationRequest(`${ORIGIN}/backend-api/conversation/${encodeURIComponent(id)}`, 'PATCH', payload);
  }

  async function sendConversationRequest(url, method, payload) {
    try {
      let accessToken = await getAccessToken();
      if (!accessToken) return { ok: false, stop: true, reason: t('无法获取 ChatGPT 登录会话，请刷新网页后重试', 'Could not get the ChatGPT session. Refresh and try again.') };
      let response = await send(accessToken);
      if (response.status === 401) {
        state.accessToken = null;
        accessToken = await getAccessToken();
        if (accessToken) response = await send(accessToken);
      }
      // 单条暂时失败不应跳过队尾。仅对明确的临时 HTTP 错误重试一次。
      if ([429, 502, 503, 504].includes(response.status)) {
        const seconds = Number(response.headers.get('Retry-After') ?? 1);
        if (seconds >= 0 && seconds <= 5) {
          await wait(Math.max(300, seconds * 1000));
          response = await send(accessToken);
        }
      }
      if (response.ok) {
        if (response.status === 204) return { ok: true };
        const data = await response.json().catch(() => null);
        const matches = payload
          ? Object.entries(payload).every(([key, value]) => data?.[key] === value)
          : data?.is_visible === false || data?.deleted === true;
        const conflict = payload
          ? Object.keys(payload).some((key) => data?.[key] !== undefined && data[key] !== payload[key])
          : data?.is_visible === true || data?.deleted === false;
        if (response.status !== 202 && !data?.error && data?.success !== false && !conflict &&
            (data?.success === true || matches)) return { ok: true };
        return { ok: false, reason: t('未收到操作成功确认，请刷新核对', 'Unconfirmed response. Refresh to verify.') };
      }
      const stop = [401, 403, 429].includes(response.status);
      return { ok: false, stop, reason: `HTTP ${response.status}${response.status === 401 ? t('，登录会话无效', ': invalid ChatGPT session') : ''}` };
    } catch (error) {
      console.warn('[GPT Batch Manager] request failed', error);
      return { ok: false, reason: t('网络请求失败，请检查扩展控制台', 'Network request failed. Check the extension console.') };
    }

    function send(token) {
      return fetch(url, {
        method,
        credentials: 'include',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
          Authorization: `Bearer ${token}`
        },
        ...(payload ? { body: JSON.stringify(payload) } : {})
      });
    }
  }

  async function getAccessToken() {
    if (state.accessToken) return state.accessToken;
    if (!state.tokenPromise) {
      state.tokenPromise = (async () => {
        const response = await fetch(`${ORIGIN}/api/auth/session`, {
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json' }
        });
        if (!response.ok) return null;
        const session = await response.json();
        state.accessToken = session.accessToken || session.access_token || null;
        return state.accessToken;
      })().finally(() => { state.tokenPromise = null; });
    }
    return state.tokenPromise;
  }

  function findConversationLink(id) {
    return getConversationLinks().find((link) => conversationId(link) === id) || null;
  }

  function actionLabel(action) {
    return { archive: t('归档', 'Archive'), move: t('移动', 'Move'),
      export: t('导出', 'Export'), delete: t('删除', 'Delete') }[action] || action;
  }

  function notify(message) {
    const toast = document.createElement('div');
    toast.className = 'gbm-toast';
    toast.innerHTML = '<span class="gbm-toast__icon" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>';
    const text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(text);
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('gbm-toast--visible'));
    setTimeout(() => {
      toast.classList.remove('gbm-toast--visible');
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  function setStatus(message) {
    ensureToolbar().querySelector('.gbm-status').textContent = message;
    ensureToolbar().classList.toggle('gbm-toolbar--visible', state.selected.size > 0 || Boolean(message));
  }

  function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
  function dateStamp() { return new Date().toISOString().slice(0, 10); }

  function findSidebar() {
    const links = [...document.querySelectorAll(SELECTOR)].filter(isConversationLink);
    const link = links.find((node) => node.closest('nav, aside')) || links[0];
    if (!link) return null;
    const nav = link.closest('nav');
    const aside = link.closest('aside');
    const sidebar = aside && !aside.querySelector('main') && (!nav || aside.contains(nav))
      ? aside
      : nav || link.parentElement?.parentElement || null;
    if (!sidebar) return null;

    // “最近”和“项目”可能各自使用一个 aside，取共同的侧栏容器。
    const sections = new Set(findSectionHeadings(sidebar).map(({ section }) => section));
    const missingSection = sections.has('recent') && !sections.has('projects') ? 'projects'
      : sections.has('projects') && !sections.has('recent') ? 'recent' : null;
    if (!missingSection) return sidebar;
    for (let parent = sidebar.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (parent.matches('main, [role="main"]') || parent.querySelector('main, [role="main"]')) break;
      if (findSectionHeadings(parent).some(({ section, node }) =>
        section === missingSection && !sidebar.contains(node))) return parent;
    }
    return sidebar;
  }

  function scheduleDecorate() {
    if (state.decorateTimer !== null) return;
    state.decorateTimer = setTimeout(() => {
      state.decorateTimer = null;
      decorate();
    }, 32);
  }

  function isOwnUiNode(node) {
    return node?.nodeType === 1 &&
      Boolean(node.matches('.gbm-starred-section, .gbm-star-btn, .gbm-project-tag, .gbm-checkbox') ||
        node.closest('.gbm-starred-section'));
  }

  function attachSidebarObserver() {
    const nextSidebar = findSidebar();
    if (!nextSidebar || nextSidebar === state.sidebar) return;
    state.sidebarObserver?.disconnect();
    state.sidebar = nextSidebar;
    state.sidebarObserver = new MutationObserver((records) => {
      const relevant = records.some((record) => {
        if (record.target?.nodeType === 1 && record.target.closest('.gbm-starred-section')) return false;
        if (record.type === 'childList') {
          const touched = [...record.addedNodes, ...record.removedNodes];
          if (touched.length && touched.every(isOwnUiNode)) return false;
          return true;
        }
        if (record.type === 'characterData') {
          return Boolean(record.target.parentElement?.closest('[data-marquee-content="true"], [class*="folder-row"], a[href*="/g/g-p-"]'));
        }
        return true;
      });
      if (relevant) scheduleDecorate();
    });
    state.sidebarObserver.observe(state.sidebar, { childList: true, subtree: true,
      characterData: true, attributes: true, attributeFilter: ['href'] });
    scheduleDecorate();
  }

  function scheduleSidebarCheck(records) {
    if (state.sidebarTimer !== null) return;
    const sidebar = state.sidebar;
    const nearbySectionAdded = sidebar?.isConnected && records.some(({ target, addedNodes }) =>
      target !== sidebar && target !== document.body && target.contains(sidebar) &&
      [...addedNodes].some((node) => node.nodeType === 1 && findSectionHeadings(node).length));
    if (sidebar?.isConnected && !nearbySectionAdded) return;
    state.sidebarTimer = setTimeout(() => {
      state.sidebarTimer = null;
      attachSidebarObserver();
    }, 50);
  }

  function detectColorScheme() {
    const root = document.documentElement;
    if (root.classList.contains('dark') || root.dataset.theme === 'dark') return 'dark';
    if (root.classList.contains('light') || root.dataset.theme === 'light') return 'light';
    const scheme = getComputedStyle(root).colorScheme || '';
    if (scheme.includes('dark') && !scheme.includes('light')) return 'dark';
    if (scheme.includes('light') && !scheme.includes('dark')) return 'light';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function syncColorScheme() {
    const next = detectColorScheme();
    if (document.documentElement.dataset.gbmTheme !== next) {
      document.documentElement.dataset.gbmTheme = next;
    }
  }

  function hasStoredSettings(raw) {
    return Boolean(raw && typeof raw === 'object' && SETTING_KEYS.some((key) => raw[key] !== undefined));
  }

  function currentSettingsPayload() {
    return {
      language,
      uiStyle,
      uiAccent,
      retroAccent,
      modernAccent,
      showFolderTags,
      enableStarred,
      starredCollapsed: state.starredCollapsed,
      settingsUpdatedAt
    };
  }

  function writeLocalSettingsCache() {
    try {
      localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(currentSettingsPayload()));
    } catch {
      // 忽略受限环境下的 localStorage 写入失败。
    }
  }

  function readLocalSettingsCache() {
    try {
      const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return hasStoredSettings(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  async function readStorageKeys(area, keys) {
    if (!area?.get) return null;
    try {
      const data = await area.get(keys);
      return data && typeof data === 'object' ? data : null;
    } catch {
      return null;
    }
  }

  function writeStoragePayload(area, payload) {
    if (!area?.set) return;
    try {
      Promise.resolve(area.set(payload)).catch(() => {});
    } catch {
      // 忽略测试桩或受限存储写入失败。
    }
  }

  function persistSettingsPatch(patch = {}) {
    settingsUpdatedAt = Date.now();
    const payload = { ...currentSettingsPayload(), ...patch, settingsUpdatedAt };
    writeLocalSettingsCache();
    const storage = globalThis.chrome?.storage;
    writeStoragePayload(storage?.local, payload);
    writeStoragePayload(storage?.sync, payload);
  }

  function pickAuthoritativeSettings(localData, syncData, cacheData) {
    const localHas = hasStoredSettings(localData);
    const syncHas = hasStoredSettings(syncData);
    const localTs = Number.isFinite(localData?.settingsUpdatedAt) ? localData.settingsUpdatedAt : 0;
    const syncTs = Number.isFinite(syncData?.settingsUpdatedAt) ? syncData.settingsUpdatedAt : 0;
    if (localHas && syncHas) {
      if (syncTs > localTs) {
        return { source: 'sync', raw: { ...localData, ...syncData } };
      }
      return { source: 'local', raw: { ...syncData, ...localData } };
    }
    if (localHas) return { source: 'local', raw: localData };
    if (syncHas) return { source: 'sync', raw: syncData };
    if (hasStoredSettings(cacheData)) return { source: 'cache', raw: cacheData };
    return { source: 'default', raw: {} };
  }

  function applyAppearance(nextStyle, nextAccent, nextRetroAccent, nextModernAccent) {
    if (nextStyle !== undefined) {
      uiStyle = nextStyle === 'modern' ? 'modern' : 'retro';
    }
    if (RETRO_ACCENTS.includes(nextRetroAccent)) retroAccent = nextRetroAccent;
    if (MODERN_ACCENTS.includes(nextModernAccent)) modernAccent = nextModernAccent;
    if (RETRO_ACCENTS.includes(nextAccent)) retroAccent = nextAccent;
    if (MODERN_ACCENTS.includes(nextAccent)) modernAccent = nextAccent;
    const allowed = uiStyle === 'modern' ? MODERN_ACCENTS : RETRO_ACCENTS;
    const preferred = uiStyle === 'modern' ? modernAccent : retroAccent;
    const candidate = allowed.includes(nextAccent) ? nextAccent : preferred;
    uiAccent = allowed.includes(candidate) ? candidate : allowed[0];
    document.documentElement.dataset.gbmStyle = uiStyle;
    document.documentElement.dataset.gbmAccent = uiAccent;
  }

  function applyTagPreference(nextShow) {
    const normalized = Boolean(nextShow);
    if (normalized === showFolderTags) return;
    showFolderTags = normalized;
    if (state.sidebar?.isConnected) scheduleDecorate();
  }

  function applyStarredPreference(nextEnable) {
    const normalized = Boolean(nextEnable);
    if (normalized === enableStarred) return;
    enableStarred = normalized;
    if (!enableStarred) {
      state.starredSection?.remove();
      state.starredSection = null;
      state.starredSignature = '';
      document.querySelectorAll('.gbm-star-btn').forEach((btn) => btn.remove());
    }
    if (state.sidebar?.isConnected) scheduleDecorate();
  }

  function applyStarredCollapsed(nextCollapsed) {
    const normalized = Boolean(nextCollapsed);
    if (normalized === state.starredCollapsed) return;
    state.starredCollapsed = normalized;
    if (enableStarred && state.sidebar?.isConnected) renderStarredSection();
  }

  function applySettingsPatch(patch = {}, { markTouched = false, respectTouched = false } = {}) {
    if (!patch || typeof patch !== 'object') return;
    const allow = (key) => patch[key] !== undefined && (!respectTouched || !touchedSettingKeys.has(key));
    if (markTouched) {
      for (const key of SETTING_KEYS) {
        if (patch[key] !== undefined) touchedSettingKeys.add(key);
      }
    }
    if (Number.isFinite(patch.settingsUpdatedAt) && patch.settingsUpdatedAt > settingsUpdatedAt) {
      settingsUpdatedAt = patch.settingsUpdatedAt;
    }
    const styleVal = allow('uiStyle') ? patch.uiStyle : undefined;
    const accentVal = allow('uiAccent') ? patch.uiAccent : undefined;
    const retroVal = allow('retroAccent') ? patch.retroAccent : undefined;
    const modernVal = allow('modernAccent') ? patch.modernAccent : undefined;
    if (styleVal !== undefined || accentVal !== undefined || retroVal !== undefined || modernVal !== undefined) {
      applyAppearance(styleVal, accentVal, retroVal, modernVal);
    }
    if (allow('showFolderTags')) applyTagPreference(patch.showFolderTags);
    if (allow('enableStarred')) applyStarredPreference(patch.enableStarred);
    if (allow('starredCollapsed')) applyStarredCollapsed(patch.starredCollapsed);
    if (allow('language')) applyLanguage(patch.language);
  }

  function init() {
    // 优先同步恢复本地缓存设置，避免新打开窗口首帧闪回默认样式。
    const cachedSettings = readLocalSettingsCache();
    if (cachedSettings) {
      applySettingsPatch(cachedSettings);
    } else {
      applyAppearance(uiStyle, uiAccent, retroAccent, modernAccent);
    }
    const cachedStarred = readLocalStarredCache();
    if (cachedStarred) {
      state.starred = normalizeStarredMap(cachedStarred);
    }
    syncColorScheme();
    state.themeObserver = new MutationObserver(syncColorScheme);
    state.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-theme']
    });
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', syncColorScheme);
    window.addEventListener('popstate', () => { if (enableStarred) renderStarredSection(); });

    ensureToolbar();
    const storage = globalThis.chrome?.storage;
    if (storage?.local || storage?.sync) {
      let starredLoadedFromEvent = false;
      const receiveSettings = (patch = {}) => {
        const incomingTs = Number.isFinite(patch.settingsUpdatedAt) ? patch.settingsUpdatedAt : 0;
        if (incomingTs && settingsUpdatedAt && incomingTs < settingsUpdatedAt) return;
        applySettingsPatch(patch, { markTouched: true });
        writeLocalSettingsCache();
      };
      storage.onChanged?.addListener((changes, area) => {
        if (area !== 'local' && area !== 'sync') return;
        const patch = {};
        for (const key of SETTING_KEYS) {
          if (changes[key]) patch[key] = changes[key].newValue;
        }
        if (Object.keys(patch).length) receiveSettings(patch);
        if (area === 'local' && changes.starredConversations) {
          starredLoadedFromEvent = true;
          state.starred = normalizeStarredMap(changes.starredConversations.newValue);
          writeLocalStarredCache(serializeStarredMap());
          if (enableStarred && state.sidebar?.isConnected) scheduleDecorate();
        }
      });
      chrome.runtime?.onMessage?.addListener((message, sender, respond) => {
        if (sender.id !== chrome.runtime.id) return;
        if (message?.type === 'gbm:set-language') {
          receiveSettings({ language: message.language });
          respond({ ok: true, language });
        } else if (message?.type === 'gbm:set-settings') {
          receiveSettings(message);
          respond({
            ok: true,
            language,
            uiStyle,
            uiAccent,
            retroAccent,
            modernAccent,
            showFolderTags,
            enableStarred,
            starredCollapsed: state.starredCollapsed
          });
        }
      });
      Promise.all([
        readStorageKeys(storage.local, [...SETTING_KEYS, 'starredConversations']),
        readStorageKeys(storage.sync, SETTING_KEYS)
      ]).then(([localRaw, syncRaw]) => {
        if (!starredLoadedFromEvent && !state.starredTouched) {
          if (localRaw && 'starredConversations' in localRaw) {
            state.starred = normalizeStarredMap(localRaw.starredConversations);
            writeLocalStarredCache(serializeStarredMap());
          } else if (cachedStarred && state.starred.size) {
            writeStoragePayload(storage.local, { starredConversations: serializeStarredMap() });
          }
        }
        const picked = pickAuthoritativeSettings(localRaw, syncRaw, cachedSettings);
        if (picked.source !== 'default') {
          applySettingsPatch(picked.raw, { respectTouched: true });
          writeLocalSettingsCache();
          const payload = currentSettingsPayload();
          if (picked.source === 'sync' || picked.source === 'cache') {
            writeStoragePayload(storage.local, payload);
          }
          if (picked.source === 'local' || picked.source === 'cache') {
            writeStoragePayload(storage.sync, payload);
          }
        }
        if (state.sidebar?.isConnected) scheduleDecorate();
      }).catch(() => {});
    }
    attachSidebarObserver();
    // 只用于发现 ChatGPT 是否重建了左侧栏，不再对每次页面变化执行完整扫描。
    state.bodyObserver = new MutationObserver(scheduleSidebarCheck);
    state.bodyObserver.observe(document.body, { childList: true, subtree: true });
  }

  function applyLanguage(saved) {
    const next = saved === 'en' ? 'en' : 'zh-CN';
    if (next === language) return;
    language = next;
    updateToolbarLabels(ensureToolbar());
    if (!state.busy && !state.selectController) setStatus('');
    refresh();
    if (state.sidebar?.isConnected) scheduleDecorate();
  }

  init();
})();
