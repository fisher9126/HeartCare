// Đồng bộ tab đang chọn với query ?tab= (để sidebar con trỏ thẳng vào tab)
import { useSearchParams } from 'react-router-dom';

export function useTab(defaultTab) {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || defaultTab;
  const setTab = (t) => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    setParams(next, { replace: true });
  };
  return [tab, setTab];
}
