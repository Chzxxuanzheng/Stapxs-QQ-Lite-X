import { logger } from '@root/src/renderer/src/function/base'
import { ContextMenuController } from '@root/src/renderer/src/function/utils/contextMenu'
import { inject } from 'vue'

function isMenuController(value: unknown): value is ContextMenuController {
	if (!value || typeof value !== 'object') return false
	const v = value as Partial<ContextMenuController>
	return (
		v.finish instanceof Promise &&
		typeof v.close === 'function' &&
		typeof v.jump === 'function'
	)
}

export function useMenuController(): ContextMenuController | undefined {
	const data = inject<unknown>('menu-controller', undefined)
	const controller = isMenuController(data) ? data : undefined

	if (!controller) {
		logger.error(
			new Error('获取菜单控制失败'),
			'获取菜单控制失败,但仍然可以通过点击空白处来关闭菜单',
		)
	}

	return controller
}
