/**
 * Issue #3：侧栏整列共用左右边界。
 * 展开夹具工作区、选中会话，悬停左侧栏顶部「更多」作为基准，
 * 检查新会话、面板、搜索、项目和会话行（含子行与折叠摘要）的
 * 行背景元素左右偏差不超过 1 CSS px。
 */
export async function run({ page, expect, fixtures }) {
  const sidebar = page.locator('[data-ct-sidebar-root]')
  const project = page.locator(`[data-ct-wb-workspace="${fixtures.workspaceId}"]`)
  const header = project.locator('.ct-wb-project').first()
  await expect(header).toBeVisible()
  if (await header.getAttribute('aria-expanded') === 'false') await header.click()

  const sessionRow = id => page.locator(`[data-ct-wb-session="${id}"]`)
  const current = sessionRow(fixtures.sessions[0].id)
  await expect(current).toBeVisible()
  await current.click()
  await expect(current).toHaveAttribute('aria-current', 'true')

  const topMore = sidebar.locator('nav button').filter({ hasText: '更多' }).first()
  await expect(topMore).toBeVisible()

  // hover 后从目标元素向上找真正绘制整行底色的元素；部分原生导航项在父容器上绘制。
  const paintedBox = async locator => {
    await locator.hover()
    return locator.evaluate(el => {
      const root = el.closest('[data-ct-sidebar-root]')
      const paints = node => {
        const bg = getComputedStyle(node).backgroundColor
        if (!bg || bg === 'transparent') return false
        const slash = bg.match(/\/\s*([\d.]+)\s*\)/)
        if (slash) return Number(slash[1]) > 0
        const rgba = bg.match(/^rgba\(([^)]+)\)/)
        if (rgba) {
          const parts = rgba[1].split(',')
          return parts.length < 4 || Number(parts[3]) > 0
        }
        return true
      }
      let node = el
      while (node !== null && node !== root && !paints(node)) node = node.parentElement
      const target = node !== null && node !== root ? node : el
      const rect = target.getBoundingClientRect()
      return { left: rect.left, right: rect.right, width: rect.width }
    })
  }

  const baseline = await paintedBox(topMore)
  expect(baseline.width).toBeGreaterThan(150)

  const aligned = async (label, locator) => {
    const box = await paintedBox(locator)
    expect(Math.abs(box.left - baseline.left), `${label} 左边界偏差`).toBeLessThanOrEqual(1)
    expect(Math.abs(box.right - baseline.right), `${label} 右边界偏差`).toBeLessThanOrEqual(1)
  }

  await aligned('新会话', sidebar.locator('[data-ct-sidebar-new]'))
  await aligned('插件', sidebar.locator('nav button').filter({ hasText: '插件' }).first())
  await aligned('自动化任务', sidebar.locator('nav button').filter({ hasText: '自动化任务' }).first())
  await aligned('搜索', sidebar.locator('.ct-wb-search-entry'))
  await aligned('项目', project.locator('.ct-wb-project').first())
  await aligned('会话', current)

  // 分叉并折叠父会话，子行与「N 个嵌套会话」摘要也必须共用同一左右边界。
  await current.click({ button: 'right' })
  await page.getByRole('menuitem', { name: '分叉会话', exact: true }).click()
  const child = project.locator('[data-ct-wb-session].is-child').first()
  await expect(child).toBeVisible()
  await aligned('子会话', child)
  await current.getByRole('button', { name: '隐藏嵌套会话', exact: true }).click()
  const summary = project.locator('.ct-wb-summary')
  await expect(summary).toContainText('1 个嵌套会话')
  await aligned('折叠摘要', summary)
}
