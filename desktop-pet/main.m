#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <signal.h>
#import <errno.h>
#import <math.h>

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
- (void)menuHide:(id)sender { [self.window orderOut:nil]; }
- (void)menuQuit:(id)sender { [NSApp terminate:nil]; }

- (void)showMenu {
  NSMenu *menu = [[NSMenu alloc] initWithTitle:@""];
  NSArray *items = @[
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
