import {
	TextEmojiData,
	EmojiData,
	ImageEmojiData,
	Resource,
} from '@root/src/renderer/src/function/adapter/interface'
import ResourceManager from '@root/src/renderer/src/function/model/resource'

export type Emoji = {
	id: string
	name: string
} & (
	| {
			type: 'text'
			content?: string
			serialize(): TextEmojiData
	  }
	| {
			type: 'image'
			content?: Resource
			serialize(): ImageEmojiData
	  }
)

abstract class EmojiBase {
	abstract readonly type: 'text' | 'image'
	abstract serialize(): TextEmojiData | ImageEmojiData

	readonly id!: string
	readonly name!: string

	/** 私有品牌位：外部无法伪造一个 Emoji（联合变名义类型/闭合） */
	declare private readonly _brand: void

	protected constructor(data: EmojiData) {
		// 只有“直接 new 基类”时才分派；子类 super() 时 new.target 是子类
		if (new.target === EmojiBase) {
			return data.type === 'text'
				? new TextEmoji(data)
				: new ImageEmoji(data)
		}
		this.id = data.id
		this.name = data.name
	}
}

class TextEmoji extends EmojiBase {
	readonly type = 'text'
	readonly content?: string

	constructor(data: TextEmojiData) {
		super(data)
		this.content = data.content
	}

	serialize(): TextEmojiData {
		return {
			type: this.type,
			id: this.id,
			name: this.name,
			content: this.content,
		}
	}
}

class ImageEmoji extends EmojiBase {
	readonly type = 'image'
	readonly content?: Resource

	constructor(data: ImageEmojiData) {
		super(data)
		if (data.content) this.content = ResourceManager.parse(data.content)
	}

	serialize(): ImageEmojiData {
		return {
			type: this.type,
			id: this.id,
			name: this.name,
			content: this.content?.serialize(),
		}
	}
}

/* 值空间：让 new Emoji(data) 合法，instanceof 也直接可用 */
export const Emoji = EmojiBase as unknown as {
	new (data: EmojiData): Emoji
	readonly prototype: Emoji
}
