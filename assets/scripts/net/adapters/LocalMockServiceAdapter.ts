/**
 * 兼容导出：本地预览 Mock 适配器已统一复用生产级 LocalGameServiceAdapter。
 */
import { LocalGameServiceAdapter } from './LocalGameServiceAdapter';

export class LocalMockServiceAdapter extends LocalGameServiceAdapter {
    public readonly name = 'local_mock';
}
