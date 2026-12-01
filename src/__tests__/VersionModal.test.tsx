import { fireEvent, render, screen } from '@testing-library/react';
import copy from 'copy-to-clipboard';
import { message } from 'antd';
import VersionModal from '../renderer/pages/main/menu/version/VersionModal';

let mockWalletUpdate: any = {};

jest.mock('../renderer/state/application/hooks', () => ({
  useApplicationWalletUpdate: () => mockWalletUpdate,
}));
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
}));
jest.mock('copy-to-clipboard', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@ant-design/icons', () => ({
  CopyOutlined: () => null,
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
    Tooltip: Box,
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
    },
    message: { success: jest.fn(), error: jest.fn() },
  };
});

beforeEach(() => {
  (copy as jest.Mock).mockReset();
  (message.success as jest.Mock).mockReset();
  (message.error as jest.Mock).mockReset();
  mockWalletUpdate = {
    currentVersionCode: 20000,
    latestWallet: {
      version: '2.0.8',
      versionCode: 20080,
      updates: '["fix"]',
      url: 'https://example.com/safe4-2.0.8.dmg',
    },
  };
});

const renderModal = () =>
  render(<VersionModal openVersionModal setOpenVersionModal={jest.fn()} />);

test('renders a copy button next to the download link', () => {
  renderModal();
  expect(screen.getByText('复制链接')).toBeTruthy();
});

test('copies the full download url and shows a success message', () => {
  (copy as jest.Mock).mockReturnValue(true);
  renderModal();
  fireEvent.click(screen.getByText('复制链接'));
  expect(copy).toHaveBeenCalledWith('https://example.com/safe4-2.0.8.dmg');
  expect(message.success).toHaveBeenCalledWith('下载链接已复制');
  expect(message.error).not.toHaveBeenCalled();
});

test('shows an error message when copying fails', () => {
  (copy as jest.Mock).mockReturnValue(false);
  renderModal();
  fireEvent.click(screen.getByText('复制链接'));
  expect(message.error).toHaveBeenCalledWith('复制失败，请手动选择链接复制');
  expect(message.success).not.toHaveBeenCalled();
});

test('hides the copy button when there is no url', () => {
  mockWalletUpdate = {
    currentVersionCode: 20000,
    latestWallet: {
      version: '2.0.8',
      versionCode: 20080,
      updates: '[]',
      url: '',
    },
  };
  renderModal();
  expect(screen.queryByText('复制链接')).toBeNull();
});
