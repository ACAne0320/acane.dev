---
title: "ncmp 使用指北"
date: "2025-02-13"
excerpt: "本文档旨在给对于从来没有接触过GitHub Actions以及Cookies相关的网络知识的萌新提供简单易懂的网易云合伙人脚本基于GitHub Actions部署的操作方式。"
source: "https://blog.nyaashino.com/post/ncmp_quickstart/"
---

本文档旨在给对于从来没有接触过`GitHub Actions`以及`Cookies`相关的网络知识的萌新提供简单易懂的[网易云合伙人脚本](https://github.com/ACAne0320/ncmp)基于GitHub Actions部署的操作方式。

## 准备工作

-   Github账号，点此[注册](https://github.com/signup)并登录
-   有**音乐合伙人**权益的网易云音乐账号，点此[登录](https://music.163.com)

## 实操步骤

### 1\. Fork ncmp 仓库

项目地址：https://github.com/ACAne0320/ncmp 进入ncmp仓库点击Fork(前提已登录) ![Fork仓库](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/fork.png) 创建仓库

1.  仓库名称，可以随便填写
2.  点击创建 ![创建仓库](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/create_rep.png)

### 2\. 获取脚本所需相关参数

#### 网易云Cookies获取

首先登录网易云音乐网页版，登录后按F12（或者鼠标右键）打开`开发者模式` 切换到网络页面 ![Network](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/network.png) 此时随便点击一下网页，发起请求（比如点击我的音乐） 在Network页面按照步骤操作

1.  打开搜索框
2.  在搜索框中搜索`_csrf`或者`MUSIC_U`
3.  找到需要的两个参数`_csrf`和`MUSIC_U`，复制下来，后面会用到 ![Cookie](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/cookie.png)

#### 邮箱通知设置（以QQ邮箱为例）

进入`QQ邮箱`\->`设置`\->`账号`\->打开`POP3/IMAP/SMTP/Exchange/CardDAV/CalDAV服务` ![QQEmail](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/qq_email.png) 记住该授权码，后续会用到

> 此授权码仅用于自己给自己发送Cookie过期提示短信，请勿暴露

![POP3](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/pop3.png)

### 3\. 设置GitHub Actions Secret

在项目仓库的`Settings`\->`Security`\->`Secrets and variables`中设置Secret ![Settings页面](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/settings.png) ![New repository Secret](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/create_secret.png)

然后将步骤2中获取的参数一一填写进去。

| Name | Secret |
| --- | --- |
| MUSIC\_U | 网易云音乐 MUSIC\_U |
| CSRF | 网易云音乐 csrf |
| NOTIFY\_EMAIL | 你的邮箱地址（此例中为 [xxxx@qq.com](mailto:xxxx@qq.com)） |
| EMAIL\_PASSWORD | 邮箱授权码（在上面步骤中获取的授权码） |
| SMTP\_SERVER | smtp.qq.com（如果是qq，直接使用这个） |
| SMTP\_PORT | 465（同上） |

创建CSRF ![Create csrf](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/create_csrf.png)

创建MUSIC\_U ![Create MUSIC\_U](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/create_music_u.png)

其他参数同理填写。

### 4\. 手动运行脚本

点击进入`Actions`页面 ![Actions页面](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/actions.png) 点击`I understand my workflows, go ahead and enable them` ![Workflow](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/workflow.png) 进入`Auto Score`，点击`Enable workflow`启用工作流 ![Enable Workflow](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/enable_workflow.png)

手动运行测试一次 ![Run Workflow](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/run_workflow.png) 可以点击进去查看详细日志 ![Click Workflow1](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/click_workflow1.png)

![Click Workflow2](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/click_workflow2.png)

![Click Workflow3](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/click_workflow3.png)

如果在前面的步骤中，设置了邮件相关参数的话，当Cookie过期时，会发送邮件提醒。此时再去Sercet中更新网易云音乐的两个Cookie 即可。

至此，使用 Github Actions 运行网易云音乐合伙人脚本的全部步骤已完成。 如果在使用过程中出现了别的问题或者有什么疑问的话，欢迎小红书私聊/邮箱联系。

如果该项目对你有帮助的话，点个免费的star吧，谢谢～ ![Star](https://r2.nyaashino.com/docs/imgs/ncmp%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8C%97/star.png)

## 相关链接

[ncmp 项目地址](https://github.com/ACAne0320/ncmp)

[网易云音乐](https://music.163.com)

[QQ邮箱](https://mail.qq.com)
