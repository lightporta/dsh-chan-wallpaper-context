#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <signal.h>
#import <errno.h>
#import <math.h>
#import <sys/socket.h>
#import <netinet/in.h>
#import <arpa/inet.h>
#import <unistd.h>
#import <fcntl.h>

@interface PetController : NSObject <NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate>
@property (nonatomic, strong) NSWindow *window;
@property (nonatomic, strong) WKWebView *web;
@property (nonatomic, copy) NSString *appDir;
@property (nonatomic, copy) NSString *dataDir;
@property (nonatomic, strong) NSTimer *dragTimer;
@property (nonatomic, strong) NSTimer *resizeTimer;
@property (nonatomic, strong) NSTimer *parentTimer;
@property (nonatomic, assign) NSPoint dragMouse;
@property (nonatomic, assign) NSPoint dragOrigin;
@property (nonatomic, assign) BOOL dragMoved;
@property (nonatomic, assign) CGFloat lastDx;
@property (nonatomic, assign) CGFloat scale;
@property (nonatomic, assign) NSPoint resizeMouse;
@property (nonatomic, assign) CGFloat resizeStartScale;
@property (nonatomic, strong) NSWindow *settingsWindow;
@property (nonatomic, strong) NSSlider *sizeSlider;
@property (nonatomic, strong) NSTextField *sizeLabel;
@property (nonatomic, strong) NSPopUpButton *moodPopup;
@property (nonatomic, strong) NSButton *topmostCheck;
@property (nonatomic, strong) NSButton *visibleCheck;
@property (nonatomic, strong) NSStatusItem *statusItem;
@property (nonatomic, assign) int controlFd;
@property (nonatomic, strong) dispatch_source_t controlSource;
@property (nonatomic, strong) NSTimer *controlTimer;
@end

@implementation PetController

- (void)applicationDidFinishLaunching:(NSNotification *)notification {
  [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
  NSString *envAppDir = NSProcessInfo.processInfo.environment[@"DSH_CHAN_PET_APP_DIR"];
  if (envAppDir.length) self.appDir = envAppDir;
  else {
    NSString *exe = [[NSProcessInfo processInfo] arguments].firstObject;
    if (!exe.length) exe = NSProcessInfo.processInfo.environment[@"_"] ?: @".";
    if (![exe isAbsolutePath]) exe = [[[NSFileManager defaultManager] currentDirectoryPath] stringByAppendingPathComponent:exe];
    NSString *dir = [[exe stringByStandardizingPath] stringByDeletingLastPathComponent];
    if ([dir containsString:@".app/Contents/MacOS"]) dir = [[[dir stringByDeletingLastPathComponent] stringByDeletingLastPathComponent] stringByDeletingLastPathComponent];
    self.appDir = dir;
  }
  NSString *envDir = NSProcessInfo.processInfo.environment[@"DSH_CHAN_PET_DATA_DIR"];
  if (envDir.length) self.dataDir = envDir;
  else {
    NSArray *support = NSSearchPathForDirectoriesInDomains(NSApplicationSupportDirectory, NSUserDomainMask, YES);
    self.dataDir = [support.firstObject stringByAppendingPathComponent:@"dsh-chan-wallpaper-context-pet"];
  }
  [self createWindow];
  [self setupStatusItem];
  [self startParentMonitor];
}

- (NSRect)defaultFrame {
  NSRect area = NSScreen.mainScreen.visibleFrame;
  CGFloat w = 360 * self.scale, h = 430 * self.scale;
  return NSMakeRect(area.origin.x + area.size.width - w - 18, area.origin.y + 8, w, h);
}

- (void)createWindow {
  self.scale = 1.0;
  NSString *positionPath = [self.dataDir stringByAppendingPathComponent:@"window-position.json"];
  NSData *saved = [NSData dataWithContentsOfFile:positionPath];
  NSDictionary *dict = nil;
  if (saved.length) {
    dict = [NSJSONSerialization JSONObjectWithData:saved options:0 error:nil];
    if (![dict isKindOfClass:NSDictionary.class]) dict = nil;
    if (dict[@"scale"]) self.scale = [self clampedScale:[dict[@"scale"] doubleValue]];
  }
  NSRect frame = [self defaultFrame];
  if (dict[@"x"] && dict[@"y"]) {
    frame.origin.x = [dict[@"x"] doubleValue];
    frame.origin.y = [dict[@"y"] doubleValue];
  }
  NSRect area = NSScreen.mainScreen.visibleFrame;
  frame.origin.x = fmax(area.origin.x - 60, fmin(frame.origin.x, NSMaxX(area) - frame.size.width + 60));
  frame.origin.y = fmax(area.origin.y - 40, fmin(frame.origin.y, NSMaxY(area) - frame.size.height + 40));
  self.window = [[NSWindow alloc] initWithContentRect:frame styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
  self.window.opaque = NO;
  self.window.backgroundColor = NSColor.clearColor;
  self.window.hasShadow = NO;
  self.window.level = NSStatusWindowLevel;
  self.window.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary | NSWindowCollectionBehaviorStationary;
  self.window.ignoresMouseEvents = NO;
  self.window.releasedWhenClosed = NO;
  self.window.title = @"DeepSeek-chan desktop pet";
  self.window.movableByWindowBackground = NO;
  WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
  [config.userContentController addScriptMessageHandler:self name:@"chanPet"];
  WKWebView *web = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, frame.size.width, frame.size.height) configuration:config];
  web.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
  web.wantsLayer = YES;
  web.layer.backgroundColor = NSColor.clearColor.CGColor;
  @try { [web setValue:@NO forKey:@"drawsBackground"]; } @catch (__unused NSException *exception) {}
  self.window.contentView = web;
  self.web = web;
  web.navigationDelegate = self;
  NSURL *url = [NSURL fileURLWithPath:[self.appDir stringByAppendingPathComponent:@"index.html"]];
  [web loadFileURL:url allowingReadAccessToURL:[NSURL fileURLWithPath:self.appDir isDirectory:YES]];
  [self.window makeKeyAndOrderFront:nil];
  [self.window orderFrontRegardless];
}

- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
  NSString *snapshotPath = NSProcessInfo.processInfo.environment[@"DSH_CHAN_PET_SNAPSHOT"];
  if (!snapshotPath.length) return;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
    WKSnapshotConfiguration *config = [[WKSnapshotConfiguration alloc] init];
    [webView takeSnapshotWithConfiguration:config completionHandler:^(NSImage *image, NSError *error) {
      if (!image || error) { [NSApp terminate:nil]; return; }
      NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithCGImage:[image CGImageForProposedRect:NULL context:nil hints:nil]];
      NSData *png = [rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
      [png writeToFile:snapshotPath atomically:YES];
      [NSApp terminate:nil];
    }];
  });
}

- (void)savePosition {
  if (!self.window) return;
  NSPoint origin = self.window.frame.origin;
  NSDictionary *dict = @{ @"x": @(origin.x), @"y": @(origin.y), @"scale": @(self.scale) };
  NSData *data = [NSJSONSerialization dataWithJSONObject:dict options:0 error:nil];
  [[NSFileManager defaultManager] createDirectoryAtPath:self.dataDir withIntermediateDirectories:YES attributes:nil error:nil];
  [data writeToFile:[self.dataDir stringByAppendingPathComponent:@"window-position.json"] atomically:YES];
}

- (CGFloat)clampedScale:(CGFloat)scale {
  return fmax(0.55, fmin(scale, 2.0));
}

- (void)applyScale:(CGFloat)newScale animated:(BOOL)animated {
  if (!self.window) return;
  newScale = [self clampedScale:newScale];
  NSRect area = (self.window.screen ?: NSScreen.mainScreen).visibleFrame;
  newScale = fmin(newScale, area.size.height / 430.0);
  NSRect old = self.window.frame;
  CGFloat width = 360 * newScale, height = 430 * newScale;
  NSRect frame = NSMakeRect(old.origin.x + (old.size.width - width) / 2, old.origin.y, width, height);
  if (NSMaxX(frame) > NSMaxX(area)) frame.origin.x = NSMaxX(area) - frame.size.width;
  if (frame.origin.x < area.origin.x) frame.origin.x = area.origin.x;
  if (frame.origin.y < area.origin.y) frame.origin.y = area.origin.y;
  if (NSMaxY(frame) > NSMaxY(area)) frame.origin.y = NSMaxY(area) - frame.size.height;
  self.scale = newScale;
  [self.window setFrame:frame display:YES animate:animated];
}

- (void)onResizeTick:(NSTimer *)timer {
  NSPoint mouse = [NSEvent mouseLocation];
  CGFloat delta = (mouse.x - self.resizeMouse.x) - (mouse.y - self.resizeMouse.y);
  [self applyScale:self.resizeStartScale * (1.0 + delta / 300.0) animated:NO];
}

- (void)resetPosition {
  [self.window setFrameOrigin:[self defaultFrame].origin];
  [self savePosition];
}

- (void)runCommand:(NSString *)command {
  NSString *escaped = [command stringByReplacingOccurrencesOfString:@"'" withString:@""];
  NSString *js = [NSString stringWithFormat:@"window.__chanPetCommand && window.__chanPetCommand('%@')", escaped];
  [self.web evaluateJavaScript:js completionHandler:nil];
}

- (void)menuPat:(id)sender { [self runCommand:@"pat"]; }
- (void)menuTurn:(id)sender { [self runCommand:@"turn"]; }
- (void)menuWork:(id)sender { [self runCommand:@"work"]; }
- (void)menuSleep:(id)sender { [self runCommand:@"sleep"]; }
- (void)menuSetScale:(NSMenuItem *)sender {
  [self applyScale:[sender.representedObject doubleValue] animated:YES];
  [self savePosition];
}
- (void)menuReset:(id)sender { [self resetPosition]; }
- (void)hidePet { [self.window orderOut:nil]; }
- (void)showPet { [self.window makeKeyAndOrderFront:nil]; [self.window orderFrontRegardless]; }
- (void)menuHide:(id)sender { [self hidePet]; }
- (void)menuQuit:(id)sender { [NSApp terminate:nil]; }
- (void)togglePet:(id)sender { if (self.window.isVisible) [self hidePet]; else [self showPet]; }

- (void)setupStatusItem {
  self.statusItem = [[NSStatusBar systemStatusBar] statusItemWithLength:NSVariableStatusItemLength];
  NSImage *icon = [NSImage imageWithSystemSymbolName:@"fish.fill" accessibilityDescription:@"DeepSeek-chan Pet"];
  if (icon) { icon.template = YES; self.statusItem.button.image = icon; }
  else self.statusItem.button.title = @"鲸";
  NSMenu *menu = [[NSMenu alloc] initWithTitle:@"Pet"];
  NSMenuItem *toggle = [[NSMenuItem alloc] initWithTitle:@"显示 / 隐藏桌宠 · Show / Hide" action:@selector(togglePet:) keyEquivalent:@""];
  toggle.target = self; [menu addItem:toggle];
  NSMenuItem *settings = [[NSMenuItem alloc] initWithTitle:@"设置… · Settings…" action:@selector(menuSettings:) keyEquivalent:@""];
  settings.target = self; [menu addItem:settings];
  [menu addItem:[NSMenuItem separatorItem]];
  NSMenuItem *quit = [[NSMenuItem alloc] initWithTitle:@"退出桌宠 · Quit" action:@selector(menuQuit:) keyEquivalent:@""];
  quit.target = self; [menu addItem:quit];
  self.statusItem.menu = menu;
}

- (void)menuSettings:(id)sender { [self showSettings]; }
- (void)closeSettings:(id)sender { [self.settingsWindow orderOut:nil]; }
- (void)sliderChanged:(id)sender {
  [self applyScale:self.sizeSlider.doubleValue / 100.0 animated:NO];
  self.sizeLabel.stringValue = [NSString stringWithFormat:@"%.0f%%", self.scale * 100.0];
  [self savePosition];
}
- (void)popupChanged:(id)sender {
  NSArray *names = @[@"auto", @"happy", @"shy", @"angry", @"sleepy", @"surprised", @"thinking", @"hungry", @"sad"];
  NSInteger index = self.moodPopup.indexOfSelectedItem;
  if (index < 0 || index >= (NSInteger)names.count) return;
  NSString *js = [NSString stringWithFormat:@"window.__chanPetExpression && window.__chanPetExpression('%@')", names[index]];
  [self.web evaluateJavaScript:js completionHandler:nil];
}
- (void)topmostChanged:(id)sender {
  self.window.level = self.topmostCheck.state == NSControlStateValueOn ? NSStatusWindowLevel : NSNormalWindowLevel;
  if (self.topmostCheck.state == NSControlStateValueOn) [self.window orderFrontRegardless];
}
- (void)visibleChanged:(id)sender {
  if (self.visibleCheck.state == NSControlStateValueOn) [self showPet];
  else [self hidePet];
}

- (void)showSettings {
  if (!self.settingsWindow) {
    NSWindow *panel = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, 390, 350) styleMask:(NSWindowStyleMaskTitled | NSWindowStyleMaskClosable) backing:NSBackingStoreBuffered defer:NO];
    panel.title = @"小鲸娘设置 / Pet Settings";
    panel.level = NSFloatingWindowLevel;
    panel.releasedWhenClosed = NO;
    [panel center];
    NSView *view = panel.contentView;
    NSTextField *title = [NSTextField labelWithString:@"桌面小鲸娘 · DeepSeek-chan"];
    title.font = [NSFont systemFontOfSize:19 weight:NSFontWeightSemibold];
    title.frame = NSMakeRect(24, 298, 340, 26);
    [view addSubview:title];
    NSTextField *subtitle = [NSTextField labelWithString:@"拖动滑块实时调整大小，设置会自动保存。\nDrag the slider to resize live. Changes are saved automatically."];
    subtitle.font = [NSFont systemFontOfSize:11];
    subtitle.textColor = NSColor.secondaryLabelColor;
    subtitle.maximumNumberOfLines = 2;
    subtitle.frame = NSMakeRect(24, 260, 342, 36);
    [view addSubview:subtitle];
    NSTextField *sizeCaption = [NSTextField labelWithString:@"桌宠大小 / Size"];
    sizeCaption.font = [NSFont systemFontOfSize:13 weight:NSFontWeightMedium];
    sizeCaption.frame = NSMakeRect(24, 224, 220, 20);
    [view addSubview:sizeCaption];
    self.sizeLabel = [NSTextField labelWithString:[NSString stringWithFormat:@"%.0f%%", self.scale * 100.0]];
    self.sizeLabel.alignment = NSTextAlignmentRight;
    self.sizeLabel.frame = NSMakeRect(286, 224, 78, 20);
    [view addSubview:self.sizeLabel];
    self.sizeSlider = [[NSSlider alloc] initWithFrame:NSMakeRect(24, 194, 340, 24)];
    self.sizeSlider.minValue = 55;
    self.sizeSlider.maxValue = 170;
    self.sizeSlider.doubleValue = self.scale * 100.0;
    self.sizeSlider.continuous = YES;
    self.sizeSlider.target = self;
    self.sizeSlider.action = @selector(sliderChanged:);
    [view addSubview:self.sizeSlider];
    NSTextField *hint = [NSTextField labelWithString:@"也可以拖动桌宠右下角 ⤡，或在桌宠上滚动滚轮。 / Drag ⤡ or scroll over her."];
    hint.font = [NSFont systemFontOfSize:11];
    hint.textColor = NSColor.secondaryLabelColor;
    hint.frame = NSMakeRect(24, 166, 342, 18);
    [view addSubview:hint];
    NSTextField *moodCaption = [NSTextField labelWithString:@"表情 / Expression"];
    moodCaption.font = [NSFont systemFontOfSize:13 weight:NSFontWeightMedium];
    moodCaption.frame = NSMakeRect(24, 132, 150, 20);
    [view addSubview:moodCaption];
    self.moodPopup = [[NSPopUpButton alloc] initWithFrame:NSMakeRect(178, 124, 186, 28) pullsDown:NO];
    [self.moodPopup addItemsWithTitles:@[@"自动 / Auto", @"开心 / Happy", @"害羞 / Shy", @"生气 / Angry", @"困倦 / Sleepy", @"惊讶 / Surprised", @"思考 / Thinking", @"干饭 / Hungry", @"难过 / Sad"]];
    self.moodPopup.target = self;
    self.moodPopup.action = @selector(popupChanged:);
    [view addSubview:self.moodPopup];
    self.topmostCheck = [NSButton checkboxWithTitle:@"始终置顶 / Always on top" target:self action:@selector(topmostChanged:)];
    self.topmostCheck.state = self.window.level == NSStatusWindowLevel ? NSControlStateValueOn : NSControlStateValueOff;
    self.topmostCheck.frame = NSMakeRect(24, 86, 300, 24);
    [view addSubview:self.topmostCheck];
    self.visibleCheck = [NSButton checkboxWithTitle:@"在桌面上显示桌宠 / Show pet on desktop" target:self action:@selector(visibleChanged:)];
    self.visibleCheck.frame = NSMakeRect(24, 52, 330, 24);
    [view addSubview:self.visibleCheck];
    NSButton *reset = [NSButton buttonWithTitle:@"回到右下角 / Reset" target:self action:@selector(menuReset:)];
    reset.frame = NSMakeRect(24, 10, 160, 28);
    [view addSubview:reset];
    NSButton *close = [NSButton buttonWithTitle:@"关闭 / Close" target:self action:@selector(closeSettings:)];
    close.frame = NSMakeRect(268, 10, 96, 28);
    [view addSubview:close];
    self.settingsWindow = panel;
  }
  self.sizeSlider.doubleValue = self.scale * 100.0;
  self.sizeLabel.stringValue = [NSString stringWithFormat:@"%.0f%%", self.scale * 100.0];
  self.visibleCheck.state = self.window.isVisible ? NSControlStateValueOn : NSControlStateValueOff;
  [self.settingsWindow makeKeyAndOrderFront:nil];
  [NSApp activateIgnoringOtherApps:YES];
}

- (void)handleControlPath:(NSString *)path {
  if ([path hasPrefix:@"/show"]) [self showPet];
  else if ([path hasPrefix:@"/hide"]) [self hidePet];
  else if ([path hasPrefix:@"/toggle"]) [self togglePet:nil];
  else if ([path hasPrefix:@"/quit"]) [NSApp terminate:nil];
  else if ([path hasPrefix:@"/scale?value="]) {
    [self applyScale:[[path substringFromIndex:13] doubleValue] animated:YES];
    [self savePosition];
  }
}

- (void)startControlServer {
  if (self.controlFd > 0) return;
  int fd = socket(AF_INET, SOCK_STREAM, 0);
  if (fd < 0) return;
  int one = 1;
  setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));
  struct sockaddr_in address = {0};
  address.sin_len = sizeof(address);
  address.sin_family = AF_INET;
  address.sin_port = htons(47831);
  address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  if (bind(fd, (struct sockaddr *)&address, sizeof(address)) != 0) { close(fd); return; }
  if (listen(fd, 8) != 0) { close(fd); return; }
  fcntl(fd, F_SETFL, fcntl(fd, F_GETFL, 0) | O_NONBLOCK);
  self.controlFd = fd;
  __weak typeof(self) weakSelf = self;
  self.controlTimer = [NSTimer scheduledTimerWithTimeInterval:0.05 repeats:YES block:^(NSTimer *timer) {
    [weakSelf drainControlClients];
  }];
}

- (void)drainControlClients {
  if (self.controlFd <= 0) return;
  fd_set ready;
  FD_ZERO(&ready);
  FD_SET(self.controlFd, &ready);
  struct timeval timeout = {0, 0};
  while (select(self.controlFd + 1, &ready, NULL, NULL, &timeout) > 0) {
    int client = accept(self.controlFd, NULL, NULL);
    if (client < 0) break;
    fcntl(client, F_SETFL, fcntl(client, F_GETFL, 0) | O_NONBLOCK);
    char buffer[4096] = {0};
    ssize_t count = -1;
    for (int attempt = 0; attempt < 20 && count <= 0; attempt++) {
      count = recv(client, buffer, sizeof(buffer) - 1, 0);
      if (count <= 0) usleep(5000);
    }
    if (count <= 0) { close(client); continue; }
    NSString *request = [NSString stringWithUTF8String:buffer] ?: @"";
    NSArray<NSString *> *parts = [request componentsSeparatedByString:@" "];
    NSString *path = parts.count > 1 ? parts[1] : @"/";
    [self handleControlPath:path];
    const char *body = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n{\"ok\":true}";
    send(client, body, strlen(body), 0);
    close(client);
    FD_ZERO(&ready);
    FD_SET(self.controlFd, &ready);
    timeout.tv_sec = 0;
    timeout.tv_usec = 0;
  }
}

- (void)showMenu {
  NSMenu *menu = [[NSMenu alloc] initWithTitle:@""];
  NSArray *items = @[
    @[@"设置… / Settings…", NSStringFromSelector(@selector(menuSettings:))],
    @[@"摸摸小鲸娘 / Pat", NSStringFromSelector(@selector(menuPat:))],
    @[@"换一面 / Turn around", NSStringFromSelector(@selector(menuTurn:))],
    @[@"工作模式 / Work mode", NSStringFromSelector(@selector(menuWork:))],
    @[@"休息一下 / Sleep", NSStringFromSelector(@selector(menuSleep:))],
  ];
  for (NSArray *item in items) {
    NSMenuItem *entry = [[NSMenuItem alloc] initWithTitle:item[0] action:NSSelectorFromString(item[1]) keyEquivalent:@""];
    entry.target = self;
    [menu addItem:entry];
  }
  NSMenuItem *sizeRoot = [[NSMenuItem alloc] initWithTitle:@"大小 / Size" action:nil keyEquivalent:@""];
  NSMenu *sizeMenu = [[NSMenu alloc] initWithTitle:@"大小 / Size"];
  NSArray *presets = @[
    @[@"小 70% / Small", @0.70],
    @[@"标准 100% / Medium", @1.0],
    @[@"大 135% / Large", @1.35],
    @[@"特大 170% / Extra large", @1.70],
  ];
  for (NSArray *preset in presets) {
    NSMenuItem *entry = [[NSMenuItem alloc] initWithTitle:preset[0] action:@selector(menuSetScale:) keyEquivalent:@""];
    entry.target = self;
    entry.representedObject = preset[1];
    entry.state = fabs(self.scale - [preset[1] doubleValue]) < 0.035 ? NSControlStateValueOn : NSControlStateValueOff;
    [sizeMenu addItem:entry];
  }
  sizeRoot.submenu = sizeMenu;
  [menu addItem:sizeRoot];
  [menu addItem:[NSMenuItem separatorItem]];
  NSArray *tail = @[
    @[@"回到右下角 / Reset position", NSStringFromSelector(@selector(menuReset:))],
    @[@"隐藏 / Hide", NSStringFromSelector(@selector(menuHide:))],
    @[@"退出桌面宠物 / Quit", NSStringFromSelector(@selector(menuQuit:))],
  ];
  for (NSArray *item in tail) {
    NSMenuItem *entry = [[NSMenuItem alloc] initWithTitle:item[0] action:NSSelectorFromString(item[1]) keyEquivalent:@""];
    entry.target = self;
    [menu addItem:entry];
  }
  [menu popUpMenuPositioningItem:nil atLocation:[NSEvent mouseLocation] inView:nil];
}

- (void)onDragTick:(NSTimer *)timer {
  NSPoint mouse = [NSEvent mouseLocation];
  CGFloat dx = mouse.x - self.dragMouse.x;
  CGFloat dy = mouse.y - self.dragMouse.y;
  if (fabs(dx) + fabs(dy) > 4) self.dragMoved = YES;
  self.lastDx = dx;
  NSRect frame = self.window.frame;
  frame.origin.x = self.dragOrigin.x + dx;
  frame.origin.y = self.dragOrigin.y + dy;
  [self.window setFrameOrigin:frame.origin];
}

- (void)userContentController:(WKUserContentController *)userContentController didReceiveScriptMessage:(WKScriptMessage *)message {
  NSDictionary *body = [message.body isKindOfClass:NSDictionary.class] ? message.body : @{};
  NSString *type = body[@"type"];
  if ([type isEqualToString:@"dragStart"]) {
    self.dragMouse = [NSEvent mouseLocation];
    self.dragOrigin = self.window.frame.origin;
    self.dragMoved = NO;
    self.lastDx = 0;
    [self.dragTimer invalidate];
    self.dragTimer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 60.0 target:self selector:@selector(onDragTick:) userInfo:nil repeats:YES];
  } else if ([type isEqualToString:@"dragEnd"]) {
    [self.dragTimer invalidate];
    self.dragTimer = nil;
    [self savePosition];
    NSString *direction = self.lastDx < 0 ? @"left" : self.lastDx > 0 ? @"right" : @"none";
    NSString *js = [NSString stringWithFormat:@"window.__chanPetResult && window.__chanPetResult({moved:%@,direction:'%@'})", self.dragMoved ? @"true" : @"false", direction];
    [self.web evaluateJavaScript:js completionHandler:nil];
  } else if ([type isEqualToString:@"menu"]) {
    [self showMenu];
  } else if ([type isEqualToString:@"resize"]) {
    CGFloat factor = [body[@"direction"] isEqualToString:@"in"] ? 1.08 : (1.0 / 1.08);
    [self applyScale:self.scale * factor animated:NO];
    [self savePosition];
  } else if ([type isEqualToString:@"resizeStart"]) {
    self.resizeMouse = [NSEvent mouseLocation];
    self.resizeStartScale = self.scale;
    [self.resizeTimer invalidate];
    self.resizeTimer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 60.0 target:self selector:@selector(onResizeTick:) userInfo:nil repeats:YES];
  } else if ([type isEqualToString:@"resizeEnd"]) {
    [self.resizeTimer invalidate];
    self.resizeTimer = nil;
    [self savePosition];
  } else if ([type isEqualToString:@"settings"]) {
    [self showSettings];
  }
}

- (void)startParentMonitor {
  NSString *value = NSProcessInfo.processInfo.environment[@"DSH_CHAN_PET_PARENT_PID"];
  pid_t pid = value.length ? (pid_t)value.intValue : 0;
  if (pid <= 0) return;
  self.parentTimer = [NSTimer scheduledTimerWithTimeInterval:2.0 repeats:YES block:^(NSTimer *timer) {
    if (kill(pid, 0) != 0 && errno == ESRCH) [NSApp terminate:nil];
  }];
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return YES; }
@end

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    NSApplication *app = NSApplication.sharedApplication;
    PetController *controller = [[PetController alloc] init];
    app.delegate = controller;
    [app run];
  }
  return 0;
}
