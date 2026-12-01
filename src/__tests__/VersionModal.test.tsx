import { fireEvent, render, screen } from '@testing-library/react';
import VersionModal from '../renderer/pages/main/menu/version/VersionModal';

let mockWalletUpdate: any = {};

jest.mock('../renderer/state/application/hooks', () => ({
  useApplicationWalletUpdate: () => mockWalletUpdate,
}));
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
}));
jest.mock('@ant-design/icons', () => ({
  NumberOutlined: () => null,
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Modal: ({ open, children }: any) =>
      open ? <div data-testid="modal">{children}</div> : null,
    Divider: () => null,
    Row: Box,
    Col: Box,
    Alert: Box,
    Space: Box,
    Button: ({ children, onClick }: any) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
    Typography: {
      Title: Box,
      Text: Box,
      Link: ({ children, onClick }: any) => (
        <button type="button" onClick={onClick}>
          {children}
        </button>
      ),
      Paragraph: ({ copyable }: any) => (
        <span data-testid="copy-link" data-text={copyable?.text}>
          {Array.isArray(copyable?.icon) ? copyable.icon[0] : copyable?.icon}
        </span>
      ),
    },
  };
});

beforeEach(() => {
  mockWalletUpdate = {
    currentVersionCode: 20000,
    latestWallet: {
      version: '2.0.9',
      versionCode: 20090,
      updates: '["fix"]',
      url: 'https://example.com/safe4-2.0.9.dmg',
    },
  };
});

const renderModal = () =>
  render(<VersionModal openVersionModal setOpenVersionModal={jest.fn()} />);

test('renders a text copy control with the full download url', () => {
  renderModal();
  expect(screen.getByTestId('copy-link').getAttribute('data-text')).toBe(
    'https://example.com/safe4-2.0.9.dmg',
  );
  expect(screen.getByText('复制链接')).toBeTruthy();
});

test('hides the copy control when there is no url', () => {
  mockWalletUpdate = {
    currentVersionCode: 20000,
    latestWallet: {
      version: '2.0.9',
      versionCode: 20090,
      updates: '[]',
      url: '',
    },
  };
  renderModal();
  expect(screen.queryByTestId('copy-link')).toBeNull();
});

test('the full url is clickable and opens in the browser', () => {
  const open = jest.spyOn(window, 'open').mockImplementation(() => null);
  renderModal();
  fireEvent.click(screen.getByText('https://example.com/safe4-2.0.9.dmg'));
  expect(open).toHaveBeenCalledWith('https://example.com/safe4-2.0.9.dmg');
  open.mockRestore();
});
