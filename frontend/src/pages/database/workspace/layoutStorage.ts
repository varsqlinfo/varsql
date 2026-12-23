import type { GoldenLayoutConvertOptions, LayoutConfig, LayoutStorageAdapter } from '@daracl/layout';
import type { WorkspaceInfo } from './apis';
import { convertGoldenLayoutConfig, isGoldenLayoutConfig } from '@daracl/layout';
import { t } from '@/common/i18n';
import { savePreference } from './apis/tools';
import { workspaceComponentMetas } from './plugins';

/*
 * SQL 작업 화면 레이아웃 저장(사용자 설정 main.database.setting).
 * - 새 화면은 varsqlLayoutConfig 속성에 @daracl/layout 형식으로 저장한다.
 * - 기존 화면이 쓰던 layoutConfig(Golden Layout JSON 문자열)는 읽기만 하고 그대로 둔다.
 *   (새 저장값이 없을 때 처음 한 번 변환해서 보여 주고, 기존 값은 지우거나 덮어쓰지 않는다)
 */

export const LAYOUT_PROP = 'varsqlLayoutConfig';
export const LEGACY_LAYOUT_PROP = 'layoutConfig';
const SETTING_KEY = 'main.database.setting';

/** 작업 화면 정보의 main.database.setting 값(객체 또는 JSON 문자열) */
export function readMainSetting(info: Pick<WorkspaceInfo, 'screenSetting'>): Record<string, unknown> {
  const raw = info.screenSetting?.[SETTING_KEY];
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) };
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      // 잘못 저장된 값은 무시하고 기본값을 쓴다
    }
  }
  return {};
}

/** 저장된 레이아웃: 새 형식 → 기존 Golden Layout 순서. 없으면 null */
export function savedLayout(setting: Record<string, unknown>): unknown {
  const current = setting[LAYOUT_PROP];
  if (current && typeof current === 'object') return current;
  const legacy = setting[LEGACY_LAYOUT_PROP];
  if (typeof legacy === 'string' && legacy.trim()) {
    try {
      return JSON.parse(legacy) as unknown;
    } catch {
      return null;
    }
  }
  if (legacy && typeof legacy === 'object') return legacy;
  return null;
}

/*
 * 컴포넌트 패널의 이름 / 제목은 plugins/index.ts 의 등록 표에서 온다.
 * 등록 표는 패널 코드를 불러오고 패널 코드는 다시 이 모듈을 불러올 수 있어서(순환), 모듈을 읽을 때가 아니라 쓸 때 계산한다.
 */

/** 기존 Golden Layout 의 pluginComponent key(componentState.key) → 컴포넌트 */
function legacyPluginPanel(key: string): { component: string; title: string } | null {
  const meta = workspaceComponentMetas().find((item) => item.legacyKey === key);
  return meta ? { component: meta.name, title: meta.title } : null;
}

/** 패널 이름(지금 언어). 저장된 레이아웃의 title 은 저장할 때 언어라서 불러올 때 이 값으로 바꾼다 */
export function panelTitles(): Record<string, string> {
  return {
    dbObject: t('객체'),
    dbMetadata: t('메타 정보'),
    sqlEditor: 'SQL',
    sqlData: t('결과'),
    ...Object.fromEntries(workspaceComponentMetas().map((meta) => [meta.name, meta.title])),
  };
}

/** 기존 Golden Layout 컴포넌트 이름 → 새 패널 */
export const goldenLayoutOptions: GoldenLayoutConvertOptions = {
  mapComponent: (name, state) => {
    switch (name) {
      case 'dbObjectComponent':
        return { component: 'dbObject', title: t('객체') };
      case 'dbMetadataComponent':
        return { component: 'dbMetadata', title: t('메타 정보') };
      case 'sqlEditorComponent':
        return { component: 'sqlEditor', title: 'SQL' };
      case 'sqlDataComponent':
        return { component: 'sqlData', title: t('결과') };
      case 'pluginComponent': {
        return legacyPluginPanel(String(state?.key ?? ''));
      }
      default:
        return null;
    }
  },
};

/** 닫으면 안 되는 기본 패널(기존 화면에서도 닫기 버튼을 지웠다) */
export const CORE_PANELS = new Set(['dbObject', 'dbMetadata', 'sqlEditor', 'sqlData']);

/**
 * 기본 패널은 닫기 버튼을 없애고(기존 Golden Layout 값은 isClosable 이 빠져 있을 수 있다),
 * 아는 패널의 이름은 지금 언어로 맞춘다.
 */
export function lockCorePanels<T>(node: T, titles: Record<string, string> = panelTitles()): T {
  const item = node as { component?: string; title?: string; closable?: boolean; children?: unknown[]; root?: unknown } | null;
  if (!item || typeof item !== 'object') return node;
  if (item.root) lockCorePanels(item.root, titles);
  if (item.component && CORE_PANELS.has(item.component)) item.closable = false;
  if (item.component && titles[item.component]) item.title = titles[item.component];
  item.children?.forEach((child) => lockCorePanels(child, titles));
  return node;
}

/** 저장값을 새 형식으로(기존 Golden Layout 이면 변환). 해석할 수 없으면 null */
export function toLayoutConfig(saved: unknown): unknown {
  if (!saved) return null;
  if (isGoldenLayoutConfig(saved)) {
    try {
      return lockCorePanels(convertGoldenLayoutConfig(saved, goldenLayoutOptions));
    } catch {
      return null;
    }
  }
  return lockCorePanels(structuredClone(saved));
}

/**
 * 레이아웃 저장소. 저장할 때는 지금 설정 값에 새 속성만 바꿔 넣는다(다른 설정과 기존 layoutConfig 는 그대로).
 */
export function createLayoutStorage(conuid: string, initial: Record<string, unknown>, save: typeof savePreference = savePreference): LayoutStorageAdapter & {
  setting: () => Record<string, unknown>;
  /** 레이아웃 말고 다른 설정 값(선택 스키마 등)만 바꿔 저장한다 */
  update: (patch: Record<string, unknown>) => Promise<void>;
} {
  let setting = { ...initial };
  return {
    setting: () => setting,
    update: async (patch) => {
      setting = { ...setting, ...patch };
      await save(conuid, SETTING_KEY, JSON.stringify(setting));
    },
    load: () => toLayoutConfig(savedLayout(setting)),
    save: async (config: LayoutConfig) => {
      setting = { ...setting, [LAYOUT_PROP]: config };
      await save(conuid, SETTING_KEY, JSON.stringify(setting));
    },
    clear: async () => {
      const { [LAYOUT_PROP]: _removed, ...rest } = setting;
      setting = rest;
      await save(conuid, SETTING_KEY, JSON.stringify(setting));
    },
  };
}
