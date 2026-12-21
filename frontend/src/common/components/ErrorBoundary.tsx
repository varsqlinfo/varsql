import type { ErrorInfo, ReactNode } from 'react';
import { Component } from 'react';
import { ErrorView } from '@/common/components/StatusView';
import { t } from '@/common/i18n';

interface ErrorBoundaryProps {
  /** 오류 화면 제목 */
  title?: string;
  /** 다시 시도를 눌렀을 때(없으면 이 영역만 다시 그린다) */
  onRetry?: () => void;
  children: ReactNode;
}

/**
 * 이 안에서 난 화면 오류(렌더링 / 생명 주기)를 여기서 멈춘다. 바깥(다른 DB 탭, 상단 메뉴)은 그대로 동작한다.
 * 이벤트 처리기와 비동기 코드의 오류는 React 가 화면을 내리지 않으므로 대상이 아니다.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  retry = () => {
    this.setState({ error: null });
    this.props.onRetry?.();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <ErrorView title={this.props.title ?? t('화면을 표시하지 못했습니다.')} message={error.message || String(error)} onRetry={this.retry} />;
  }
}
