

import { CopyOutlined, NumberOutlined } from "@ant-design/icons"
import { Alert, Badge, Button, Col, Divider, Modal, Row, Typography, message } from "antd"
import { useTranslation } from "react-i18next";
import { useApplicationWalletUpdate } from "../../../../state/application/hooks";
import { useDispatch } from "react-redux";
import { applicationUpdateWalletUpdateIgore } from "../../../../state/application/action";
import { useMemo } from "react";
import copy from "copy-to-clipboard";

const { Title, Text, Link } = Typography;


export default ({
  openVersionModal, setOpenVersionModal
}: {
  openVersionModal: boolean,
  setOpenVersionModal: (openVersionModal: boolean) => void
}) => {

  const walletUpdate = useApplicationWalletUpdate();
  const walletTooLow = walletUpdate.latestWallet ? walletUpdate.latestWallet.versionCode - walletUpdate.currentVersionCode > 20 : false;

  const dispatch = useDispatch();
  const updates = useMemo(() => {
    if (walletUpdate.latestWallet) {
      try {
        const arr = JSON.parse(walletUpdate.latestWallet.updates);
        if (typeof arr == 'object') {
          return arr;
        }
      } catch (err) {
        console.log("[VersionModal.tsx] parse wallet.updates error", err);
        return [];
      }
      return [];
    }
  }, [walletUpdate]);

  const cancel = () => {
    setOpenVersionModal(false);
    dispatch(applicationUpdateWalletUpdateIgore(true));
  }

  const copyDownloadUrl = () => {
    const url = walletUpdate.latestWallet?.url;
    if (!url) {
      return;
    }
    if (copy(url)) {
      message.success("下载链接已复制");
    } else {
      message.error("复制失败，请手动选择链接复制");
    }
  }

  return <>
    <Modal title="版本更新" open={openVersionModal} footer={null} destroyOnClose onCancel={cancel}>
      <Divider />
      <Row>
        {
          walletTooLow && <Col span={24} style={{ marginBottom: "20px" }}>
            <Alert type="warning" showIcon message={<>
              您当前使用的版本太低,强烈推荐您安装最新钱包.
            </>} />
          </Col>
        }
        <Col span={24}>
          <Text type="secondary">最新版本</Text><br />
          <Text strong>{walletUpdate.latestWallet?.version}</Text>
        </Col>
        <Col span={24} style={{ marginTop: "5px" }}>
          {
            updates && <>
              <Text type="secondary">更新日志</Text>
              <ul style={{ marginTop: "5px" }}>
                {
                  updates.map((tip: string) => {
                    return <li>{tip}</li>
                  })
                }
              </ul>
            </>
          }
        </Col>
        <Col span={24}>
          {
            walletUpdate.latestWallet && <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <Text type="secondary">下载链接</Text>
                {
                  walletUpdate.latestWallet.url &&
                  <Button size="small" type="text" icon={<CopyOutlined />} onClick={copyDownloadUrl}>
                    复制链接
                  </Button>
                }
              </div>
              <div style={{ marginTop: "4px", wordBreak: "break-all" }}>
                <Link onClick={() => walletUpdate.latestWallet && window.open(walletUpdate.latestWallet.url)}>
                  {
                    walletUpdate.latestWallet.url
                  }
                </Link>
              </div>
              <Alert style={{ marginTop: "5px" }} type="info" message={"下载最新钱包后,关闭钱包程序,运行新版本安装文件即可."} />
            </>
          }
        </Col>
      </Row>
      <Divider />
      <Row>
        <Col span={24}>
          <Button onClick={cancel} style={{ float: "right" }}>关闭</Button>
        </Col>
      </Row>
    </Modal>
  </>

}
