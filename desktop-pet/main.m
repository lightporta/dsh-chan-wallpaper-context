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
#import <sys/file.h>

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
@property (nonatomic, copy) NSString *expressionName;
@property (nonatomic, copy) NSString *languageName;
@property (nonatomic, assign) BOOL topmostEnabled;
@property (nonatomic, strong) WKWebView *settingsWeb;
@property (nonatomic, assign) int lockFd;
@property (nonatomic, strong) NSTimer *settingsDragTimer;
@property (nonatomic, assign) NSPoint settingsDragMouse;
@property (nonatomic, assign) NSPoint settingsDragOrigin;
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
  [[NSFileManager defaultManager] createDirectoryAtPath:self.dataDir withIntermediateDirectories:YES attributes:nil error:nil];
  int lockFd = open([[self.dataDir stringByAppendingPathComponent:@"pet.lock"] fileSystemRepresentation], O_CREAT | O_RDWR, 0600);
  if (lockFd < 0 || flock(lockFd, LOCK_EX | LOCK_NB) != 0) {
    if (lockFd >= 0) close(lockFd);
    _exit(42);
  }
  self.lockFd = lockFd;
  [self createWindow];
  [self setupStatusItem];
  [self startParentMonitor];
  [self startControlServer];
  self.expressionName = @"auto";
  self.languageName = @"zh";
  self.topmostEnabled = YES;
  __weak typeof(self) weakSelf = self;
  self.controlTimer = [NSTimer scheduledTimerWithTimeInterval:0.25 repeats:YES block:^(NSTimer *timer) {
    [weakSelf pollControlFile];
  }];
}

- (NSString *)controlPath {
  return [self.dataDir stringByAppendingPathComponent:@"control.json"];
}
- (void)writeControlState {
  NSMutableDictionary *state = [NSMutableDictionary dictionary];
  NSData *existing = [NSData dataWithContentsOfFile:[self controlPath]];
  if (existing.length) {
    NSDictionary *dict = [NSJSONSerialization JSONObjectWithData:existing options:0 error:nil];
    if ([dict isKindOfClass:NSDictionary.class]) [state addEntriesFromDictionary:dict];
  }
  state[@"visible"] = @(self.window.isVisible);
  state[@"scale"] = @(self.scale);
  state[@"topmost"] = @(self.topmostEnabled);
  state[@"expression"] = self.expressionName ?: @"auto";
  state[@"language"] = self.languageName ?: @"zh";
  state[@"revision"] = @((long long)(NSDate.date.timeIntervalSince1970 * 1000.0));
  [[NSFileManager defaultManager] createDirectoryAtPath:self.dataDir withIntermediateDirectories:YES attributes:nil error:nil];
  NSData *data = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
  [data writeToFile:[self controlPath] atomically:YES];
}
- (void)writeNativeState {
  NSDictionary *state = @{
    @"visible": @(self.window.isVisible), @"scale": @(self.scale),
    @"expression": self.expressionName ?: @"auto", @"language": self.languageName ?: @"zh", @"topmost": @(self.topmostEnabled),
    @"running": @YES,
  };
  NSData *data = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
  [data writeToFile:[self.dataDir stringByAppendingPathComponent:@"state.json"] atomically:YES];
}
- (void)applyExpressionCommand:(NSString *)name {
  self.expressionName = name ?: @"auto";
  NSString *escaped = [self.expressionName stringByReplacingOccurrencesOfString:@"'" withString:@""];
  NSString *js = [NSString stringWithFormat:@"window.__chanPetExpression && window.__chanPetExpression('%@')", escaped];
  [self.web evaluateJavaScript:js completionHandler:nil];
}
- (void)applyLanguageCommand:(NSString *)lang {
  NSString *safe = [lang isEqualToString:@"en"] ? @"en" : @"zh";
  NSString *js = [NSString stringWithFormat:@"window.__chanPetLanguage && window.__chanPetLanguage('%@')", safe];
  [self.web evaluateJavaScript:js completionHandler:nil];
}
- (void)pollControlFile {
  if (!self.window) return;
  NSData *data = [NSData dataWithContentsOfFile:[self controlPath]];
  if (!data.length) { [self writeNativeState]; return; }
  NSDictionary *dict = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
  if (![dict isKindOfClass:NSDictionary.class]) return;
  if (dict[@"visible"]) {
    BOOL wantVisible = [dict[@"visible"] boolValue];
    if (wantVisible && !self.window.isVisible) [self.window orderFrontRegardless];
    else if (!wantVisible && self.window.isVisible) [self.window orderOut:nil];
  }
  if (dict[@"scale"]) {
    CGFloat wanted = [dict[@"scale"] doubleValue];
    if (wanted >= 0.55 && wanted <= 2.0 && fabs(wanted - self.scale) > 0.004) [self applyScale:wanted animated:NO];
  }
  if (dict[@"topmost"]) self.topmostEnabled = [dict[@"topmost"] boolValue];
  self.window.level = self.topmostEnabled ? NSStatusWindowLevel : NSNormalWindowLevel;
  NSString *expression = [dict[@"expression"] isKindOfClass:NSString.class] ? dict[@"expression"] : nil;
  if (expression.length && ![expression isEqualToString:self.expressionName]) [self applyExpressionCommand:expression];
  NSString *language = [dict[@"language"] isKindOfClass:NSString.class] ? dict[@"language"] : nil;
  if (language.length && ![language isEqualToString:self.languageName]) {
    self.languageName = [language isEqualToString:@"en"] ? @"en" : @"zh";
    [self applyLanguageCommand:self.languageName];
  }
  [self writeNativeState];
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
  NSString *settingsShot = NSProcessInfo.processInfo.environment[@"DSH_CHAN_PET_SETTINGS_SNAPSHOT"];
  if (settingsShot.length) {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.4 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      [self showSettings];
    });
    return;
  }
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
  [self writeControlState];
}
- (void)menuReset:(id)sender { [self resetPosition]; }
- (void)hidePet { [self.window orderOut:nil]; [self writeControlState]; }
- (void)showPet { [self.window makeKeyAndOrderFront:nil]; [self.window orderFrontRegardless]; [self writeControlState]; }
- (void)menuHide:(id)sender { [self hidePet]; }
- (void)menuQuit:(id)sender {
  NSMutableDictionary *state = [NSMutableDictionary dictionary];
  NSData *existing = [NSData dataWithContentsOfFile:[self controlPath]];
  if (existing.length) {
    NSDictionary *dict = [NSJSONSerialization JSONObjectWithData:existing options:0 error:nil];
    if ([dict isKindOfClass:NSDictionary.class]) [state addEntriesFromDictionary:dict];
  }
  state[@"visible"] = @NO;
  state[@"running"] = @NO;
  state[@"revision"] = @((long long)(NSDate.date.timeIntervalSince1970 * 1000.0));
  NSData *data = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
  [data writeToFile:[self controlPath] atomically:YES];
  NSDictionary *stopped = @{ @"visible": @NO, @"running": @NO, @"scale": @(self.scale), @"expression": self.expressionName ?: @"auto", @"language": self.languageName ?: @"zh", @"topmost": @(self.topmostEnabled) };
  NSData *stoppedData = [NSJSONSerialization dataWithJSONObject:stopped options:0 error:nil];
  [stoppedData writeToFile:[self.dataDir stringByAppendingPathComponent:@"state.json"] atomically:YES];
  [NSApp terminate:nil];
}
- (void)togglePet:(id)sender { if (self.window.isVisible) [self hidePet]; else [self showPet]; }

- (void)setupStatusItem {
  self.statusItem = [[NSStatusBar systemStatusBar] statusItemWithLength:NSVariableStatusItemLength];
  NSImage *icon = [[NSImage alloc] initWithContentsOfFile:[self.appDir stringByAppendingPathComponent:@"assets/deepseek-logo.png"]];
  if (icon) { icon.size = NSMakeSize(19, 14); icon.template = YES; self.statusItem.button.image = icon; }
  else self.statusItem.button.title = @"鲸";
  NSMenu *menu = [[NSMenu alloc] initWithTitle:@"Pet"];
  NSMenuItem *show = [[NSMenuItem alloc] initWithTitle:@"显示大肥鱼 · Show" action:@selector(showFromStatus:) keyEquivalent:@""];
  show.target = self; [menu addItem:show];
  NSMenuItem *hide = [[NSMenuItem alloc] initWithTitle:@"隐藏大肥鱼 · Hide" action:@selector(hideFromStatus:) keyEquivalent:@""];
  hide.target = self; [menu addItem:hide];
  NSMenuItem *settings = [[NSMenuItem alloc] initWithTitle:@"设置… · Settings…" action:@selector(menuSettings:) keyEquivalent:@""];
  settings.target = self; [menu addItem:settings];
  [menu addItem:[NSMenuItem separatorItem]];
  NSMenuItem *quit = [[NSMenuItem alloc] initWithTitle:@"退出大肥鱼 · Quit" action:@selector(menuQuit:) keyEquivalent:@""];
  quit.target = self; [menu addItem:quit];
  self.statusItem.menu = menu;
}
- (void)showFromStatus:(id)sender { [self showPet]; }
- (void)hideFromStatus:(id)sender { [self hidePet]; }

- (void)menuSettings:(id)sender { [self showSettings]; }
- (void)closeSettings:(id)sender { [self.settingsWindow orderOut:nil]; }
- (void)sliderChanged:(id)sender {
  [self applyScale:self.sizeSlider.doubleValue / 100.0 animated:NO];
  self.sizeLabel.stringValue = [NSString stringWithFormat:@"%.0f%%", self.scale * 100.0];
  [self savePosition];
  [self writeControlState];
}
- (void)popupChanged:(id)sender {
  NSArray *names = @[@"auto", @"happy", @"shy", @"angry", @"sleepy", @"surprised", @"thinking", @"hungry", @"sad"];
  NSInteger index = self.moodPopup.indexOfSelectedItem;
  if (index < 0 || index >= (NSInteger)names.count) return;
  [self applyExpressionCommand:names[index]];
  [self writeControlState];
}
- (void)topmostChanged:(id)sender {
  self.topmostEnabled = self.topmostCheck.state == NSControlStateValueOn;
  self.window.level = self.topmostEnabled ? NSStatusWindowLevel : NSNormalWindowLevel;
  if (self.topmostEnabled) [self.window orderFrontRegardless];
  [self writeControlState];
}
- (void)visibleChanged:(id)sender {
  if (self.visibleCheck.state == NSControlStateValueOn) [self showPet];
  else [self hidePet];
}

- (void)pushSettingsState {
  if (!self.settingsWeb || !self.window) return;
  NSDictionary *state = @{
    @"visible": @(self.window.isVisible), @"scale": @(self.scale * 100.0),
    @"expression": self.expressionName ?: @"auto", @"language": self.languageName ?: @"zh", @"topmost": @(self.topmostEnabled),
  };
  NSData *data = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
  NSString *json = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  NSString *js = [NSString stringWithFormat:@"window.__petSettingsState && window.__petSettingsState(%@)", json];
  [self.settingsWeb evaluateJavaScript:js completionHandler:nil];
}
- (void)settingsDragStart {
  if (!self.settingsWindow) return;
  self.settingsDragMouse = [NSEvent mouseLocation];
  self.settingsDragOrigin = self.settingsWindow.frame.origin;
  [self.settingsDragTimer invalidate];
  self.settingsDragTimer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 60.0 target:self selector:@selector(onSettingsDragTick:) userInfo:nil repeats:YES];
}
- (void)onSettingsDragTick:(NSTimer *)timer {
  if (!self.settingsWindow) return;
  NSPoint mouse = [NSEvent mouseLocation];
  CGFloat dx = mouse.x - self.settingsDragMouse.x;
  CGFloat dy = mouse.y - self.settingsDragMouse.y;
  [self.settingsWindow setFrameOrigin:NSMakePoint(self.settingsDragOrigin.x + dx, self.settingsDragOrigin.y + dy)];
}
- (void)settingsDragEnd {
  [self.settingsDragTimer invalidate];
  self.settingsDragTimer = nil;
}
- (void)showSettings {
  if (!self.settingsWindow) {
    NSRect frame = NSMakeRect(0, 0, 420, 610);
    NSWindow *panel = [[NSWindow alloc] initWithContentRect:frame styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
    panel.opaque = NO;
    panel.backgroundColor = NSColor.clearColor;
    panel.hasShadow = YES;
    panel.level = NSFloatingWindowLevel;
    panel.releasedWhenClosed = NO;
    panel.movableByWindowBackground = YES;
    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    [config.userContentController addScriptMessageHandler:self name:@"settings"];
    WKWebView *webview = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 420, 610) configuration:config];
    webview.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    webview.wantsLayer = YES;
    webview.layer.backgroundColor = NSColor.clearColor.CGColor;
    @try { [webview setValue:@NO forKey:@"drawsBackground"]; } @catch (__unused NSException *exception) {}
    panel.contentView = webview;
    self.settingsWeb = webview;
    self.settingsWindow = panel;
    NSURL *url = [NSURL fileURLWithPath:[self.appDir stringByAppendingPathComponent:@"settings.html"]];
    [webview loadFileURL:url allowingReadAccessToURL:[NSURL fileURLWithPath:self.appDir isDirectory:YES]];
  }
  [self.settingsWindow makeKeyAndOrderFront:nil];
  [NSApp activateIgnoringOtherApps:YES];
  [self pushSettingsState];
  NSString *settingsShot = NSProcessInfo.processInfo.environment[@"DSH_CHAN_PET_SETTINGS_SNAPSHOT"];
  if (settingsShot.length) {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.4 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
      WKSnapshotConfiguration *config = [[WKSnapshotConfiguration alloc] init];
      [self.settingsWeb takeSnapshotWithConfiguration:config completionHandler:^(NSImage *image, NSError *error) {
        if (image && !error) {
          NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithCGImage:[image CGImageForProposedRect:NULL context:nil hints:nil]];
          NSData *png = [rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
          [png writeToFile:settingsShot atomically:YES];
        }
        [NSApp terminate:nil];
      }];
    });
  }
}
- (void)handleSettingsMessage:(NSDictionary *)body {
  NSString *type = [body[@"type"] isKindOfClass:NSString.class] ? body[@"type"] : @"";
  if ([type isEqualToString:@"scale"]) {
    [self applyScale:[body[@"value"] doubleValue] / 100.0 animated:NO];
    [self savePosition];
    [self writeControlState];
  } else if ([type isEqualToString:@"expression"]) {
    [self applyExpressionCommand:body[@"value"]];
    [self writeControlState];
  } else if ([type isEqualToString:@"language"]) {
    self.languageName = [body[@"value"] isEqualToString:@"en"] ? @"en" : @"zh";
    [self applyLanguageCommand:self.languageName];
    [self writeControlState];
  } else if ([type isEqualToString:@"visible"]) {
    if ([body[@"value"] boolValue]) [self showPet]; else [self hidePet];
  } else if ([type isEqualToString:@"topmost"]) {
    self.topmostEnabled = [body[@"value"] boolValue];
    self.window.level = self.topmostEnabled ? NSStatusWindowLevel : NSNormalWindowLevel;
    if (self.topmostEnabled) [self.window orderFrontRegardless];
    [self writeControlState];
  } else if ([type isEqualToString:@"reset"]) {
    [self resetPosition];
  } else if ([type isEqualToString:@"close"]) {
    [self.settingsWindow orderOut:nil];
  } else if ([type isEqualToString:@"windowDragStart"]) {
    [self settingsDragStart];
  } else if ([type isEqualToString:@"windowDragEnd"]) {
    [self settingsDragEnd];
  } else if ([type isEqualToString:@"quit"]) {
    [self menuQuit:nil];
    return;
  }
  [self pushSettingsState];
}
- (void)handleControlPath:(NSString *)path {
  if ([path hasPrefix:@"/show"]) [self showPet];
  else if ([path hasPrefix:@"/hide"]) [self hidePet];
  else if ([path hasPrefix:@"/toggle"]) [self togglePet:nil];
  else if ([path hasPrefix:@"/quit"]) [self menuQuit:nil];
  else if ([path hasPrefix:@"/language?value="]) {
    self.languageName = [[path substringFromIndex:16] isEqualToString:@"en"] ? @"en" : @"zh";
    [self applyLanguageCommand:self.languageName];
    [self writeControlState];
  }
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
    if ([path hasPrefix:@"/state"]) {
      NSDictionary *state = @{ @"visible": @(self.window.isVisible), @"running": @YES, @"scale": @(self.scale), @"expression": self.expressionName ?: @"auto", @"language": self.languageName ?: @"zh", @"topmost": @(self.topmostEnabled) };
      NSData *payload = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
      NSString *json = [[NSString alloc] initWithData:payload encoding:NSUTF8StringEncoding];
      NSString *response = [NSString stringWithFormat:@"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n%@", json];
      send(client, response.UTF8String, response.length, 0);
    } else {
      const char *body = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n{\"ok\":true}";
      send(client, body, strlen(body), 0);
    }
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
    @[@"摸摸大肥鱼 / Pat", NSStringFromSelector(@selector(menuPat:))],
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
  if ([message.name isEqualToString:@"settings"]) {
    [self handleSettingsMessage:body];
    return;
  }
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

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return NO; }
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
