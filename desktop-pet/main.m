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
@property (nonatomic, strong) NSTimer *physicsTimer;
@property (nonatomic, strong) NSTimer *roamTimer;
@property (nonatomic, strong) NSTimer *resizeTimer;
@property (nonatomic, strong) NSTimer *parentTimer;
@property (nonatomic, assign) NSPoint dragMouse;
@property (nonatomic, assign) NSPoint dragOrigin;
@property (nonatomic, assign) NSPoint prevDragMouse;
@property (nonatomic, assign) NSTimeInterval prevDragTime;
@property (nonatomic, assign) NSTimeInterval lastMoveTime;
@property (nonatomic, assign) CGFloat velX;
@property (nonatomic, assign) CGFloat velY;
@property (nonatomic, assign) NSTimeInterval lastPhysicsTime;
@property (nonatomic, assign) NSTimeInterval lastImpactTime;
@property (nonatomic, assign) CGFloat roamStartX;
@property (nonatomic, assign) CGFloat roamTargetX;
@property (nonatomic, assign) NSTimeInterval roamStartTime;
@property (nonatomic, assign) NSTimeInterval roamDuration;
@property (nonatomic, assign) BOOL roamHitEdge;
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
@property (nonatomic, assign) BOOL workStatusEnabled;
@property (nonatomic, assign) BOOL roamEnabled;
@property (nonatomic, assign) BOOL soundEnabled;
@property (nonatomic, assign) long long lastLiveEventSeq;
@property (nonatomic, assign) long long lastCommandSeq;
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
  self.expressionName = @"auto";
  self.languageName = @"zh";
  self.topmostEnabled = YES;
  self.workStatusEnabled = YES;
  self.roamEnabled = YES;
  self.soundEnabled = YES;
  self.lastLiveEventSeq = 0;
  self.lastCommandSeq = 0;
  [self createWindow];
  [self setupStatusItem];
  [self startParentMonitor];
  [self startControlServer];
  __weak typeof(self) weakSelf = self;
  self.controlTimer = [NSTimer scheduledTimerWithTimeInterval:0.25 repeats:YES block:^(NSTimer *timer) {
    [weakSelf pollControlFile];
  }];
}

- (NSString *)controlPath {
  return [self.dataDir stringByAppendingPathComponent:@"control.json"];
}

- (NSDictionary *)currentStateDictionary:(BOOL)running {
  return @{
    @"visible": @(self.window.isVisible),
    @"running": @(running),
    @"platform": @"darwin",
    @"controlsMode": @"native",
    @"scale": @(self.scale),
    @"expression": self.expressionName ?: @"auto",
    @"language": self.languageName ?: @"zh",
    @"topmost": @(self.topmostEnabled),
    @"workStatusEnabled": @(self.workStatusEnabled),
    @"roamEnabled": @(self.roamEnabled),
    @"soundEnabled": @(self.soundEnabled),
  };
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
  state[@"workStatusEnabled"] = @(self.workStatusEnabled);
  state[@"roamEnabled"] = @(self.roamEnabled);
  state[@"soundEnabled"] = @(self.soundEnabled);
  state[@"revision"] = @((long long)(NSDate.date.timeIntervalSince1970 * 1000.0));
  [[NSFileManager defaultManager] createDirectoryAtPath:self.dataDir withIntermediateDirectories:YES attributes:nil error:nil];
  NSData *data = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
  [data writeToFile:[self controlPath] atomically:YES];
}

- (void)writeNativeState {
  NSDictionary *state = [self currentStateDictionary:YES];
  NSData *data = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
  [data writeToFile:[self.dataDir stringByAppendingPathComponent:@"state.json"] atomically:YES];
}

- (void)pushFlagsToPetWeb {
  if (!self.web) return;
  NSDictionary *flags = @{
    @"workStatusEnabled": @(self.workStatusEnabled),
    @"roamEnabled": @(self.roamEnabled),
    @"soundEnabled": @(self.soundEnabled),
    @"language": self.languageName ?: @"zh",
  };
  NSData *data = [NSJSONSerialization dataWithJSONObject:flags options:0 error:nil];
  if (!data.length) return;
  NSString *json = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  NSString *js = [NSString stringWithFormat:@"window.__chanPetFlags && window.__chanPetFlags(%@)", json];
  [self.web evaluateJavaScript:js completionHandler:nil];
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

- (void)forwardLiveEventIfFresh:(NSDictionary *)liveEvent {
  if (![liveEvent isKindOfClass:NSDictionary.class]) return;
  NSNumber *seqNum = liveEvent[@"seq"];
  if (![seqNum isKindOfClass:NSNumber.class]) return;
  long long seq = seqNum.longLongValue;
  if (seq <= self.lastLiveEventSeq) return;
  self.lastLiveEventSeq = seq;
  if (!self.workStatusEnabled || !self.web) return;
  NSNumber *tsNum = liveEvent[@"ts"];
  long long nowMs = (long long)(NSDate.date.timeIntervalSince1970 * 1000.0);
  if ([tsNum isKindOfClass:NSNumber.class] && llabs(nowMs - tsNum.longLongValue) > 20000) {
    return; // Ignore stale events left over in control.json from an older session
  }
  NSData *data = [NSJSONSerialization dataWithJSONObject:liveEvent options:0 error:nil];
  if (!data.length) return;
  NSString *json = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  NSString *js = [NSString stringWithFormat:@"window.__chanPetLiveEvent && window.__chanPetLiveEvent(%@)", json];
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

  BOOL flagsChanged = NO;
  if (dict[@"workStatusEnabled"] && [dict[@"workStatusEnabled"] boolValue] != self.workStatusEnabled) {
    self.workStatusEnabled = [dict[@"workStatusEnabled"] boolValue];
    flagsChanged = YES;
  }
  if (dict[@"roamEnabled"] && [dict[@"roamEnabled"] boolValue] != self.roamEnabled) {
    self.roamEnabled = [dict[@"roamEnabled"] boolValue];
    if (!self.roamEnabled) [self cancelMotionTimers];
    flagsChanged = YES;
  }
  if (dict[@"soundEnabled"] && [dict[@"soundEnabled"] boolValue] != self.soundEnabled) {
    self.soundEnabled = [dict[@"soundEnabled"] boolValue];
    flagsChanged = YES;
  }
  NSString *expression = [dict[@"expression"] isKindOfClass:NSString.class] ? dict[@"expression"] : nil;
  if (expression.length && ![expression isEqualToString:self.expressionName]) [self applyExpressionCommand:expression];
  NSString *language = [dict[@"language"] isKindOfClass:NSString.class] ? dict[@"language"] : nil;
  if (language.length && ![language isEqualToString:self.languageName]) {
    self.languageName = [language isEqualToString:@"en"] ? @"en" : @"zh";
    [self applyLanguageCommand:self.languageName];
    flagsChanged = YES;
  }
  if (flagsChanged) {
    [self pushFlagsToPetWeb];
    [self pushSettingsState];
  }
  if ([dict[@"liveEvent"] isKindOfClass:NSDictionary.class]) {
    [self forwardLiveEventIfFresh:dict[@"liveEvent"]];
  }
  if ([dict[@"command"] isKindOfClass:NSDictionary.class]) {
    NSDictionary *cmdDict = dict[@"command"];
    NSNumber *seqNum = cmdDict[@"seq"];
    NSNumber *tsNum = cmdDict[@"ts"];
    NSString *action = [cmdDict[@"action"] isKindOfClass:NSString.class] ? cmdDict[@"action"] : @"";
    long long seq = [seqNum isKindOfClass:NSNumber.class] ? seqNum.longLongValue : 0;
    long long nowMs = (long long)(NSDate.date.timeIntervalSince1970 * 1000.0);
    BOOL fresh = ![tsNum isKindOfClass:NSNumber.class] || llabs(nowMs - tsNum.longLongValue) <= 20000;
    if (seq > self.lastCommandSeq && action.length) {
      self.lastCommandSeq = seq;
      if (fresh) {
        if ([action isEqualToString:@"reset"]) [self resetPosition];
        else if ([action isEqualToString:@"quit"]) { [self menuQuit:nil]; return; }
        else [self runCommand:action];
      }
    }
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
  if (webView == self.web) {
    [self applyLanguageCommand:self.languageName ?: @"zh"];
    [self pushFlagsToPetWeb];
  }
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
  [self cancelMotionTimers];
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

- (void)cancelMotionTimers {
  [self.physicsTimer invalidate];
  self.physicsTimer = nil;
  [self.roamTimer invalidate];
  self.roamTimer = nil;
}

- (void)resetPosition {
  [self cancelMotionTimers];
  [self.window setFrameOrigin:[self defaultFrame].origin];
  [self savePosition];
}

- (void)runCommand:(NSString *)command {
  NSString *escaped = [command stringByReplacingOccurrencesOfString:@"'" withString:@""];
  NSString *js = [NSString stringWithFormat:@"window.__chanPetCommand && window.__chanPetCommand('%@')", escaped];
  [self.web evaluateJavaScript:js completionHandler:nil];
}

- (void)menuPat:(id)sender { [self runCommand:@"pat"]; }
- (void)menuFeed:(id)sender { [self runCommand:@"feed"]; }
- (void)menuWhisper:(id)sender { [self runCommand:@"whisper"]; }
- (void)menuTurn:(id)sender { [self runCommand:@"turn"]; }
- (void)menuWork:(id)sender { [self runCommand:@"work"]; }
- (void)menuSleep:(id)sender { [self runCommand:@"sleep"]; }
- (void)menuToggleWorkStatus:(id)sender {
  self.workStatusEnabled = !self.workStatusEnabled;
  [self writeControlState];
  [self pushFlagsToPetWeb];
  [self pushSettingsState];
}
- (void)menuToggleRoam:(id)sender {
  self.roamEnabled = !self.roamEnabled;
  if (!self.roamEnabled) [self cancelMotionTimers];
  [self writeControlState];
  [self pushFlagsToPetWeb];
  [self pushSettingsState];
}
- (void)menuToggleSound:(id)sender {
  self.soundEnabled = !self.soundEnabled;
  [self writeControlState];
  [self pushFlagsToPetWeb];
  [self pushSettingsState];
}
- (void)menuSetScale:(NSMenuItem *)sender {
  [self applyScale:[sender.representedObject doubleValue] animated:YES];
  [self savePosition];
  [self writeControlState];
}
- (void)menuReset:(id)sender { [self resetPosition]; }
- (void)hidePet { [self cancelMotionTimers]; [self.window orderOut:nil]; [self writeControlState]; }
- (void)showPet { [self.window makeKeyAndOrderFront:nil]; [self.window orderFrontRegardless]; [self writeControlState]; }
- (void)menuHide:(id)sender { [self hidePet]; }
- (void)menuQuit:(id)sender {
  [self cancelMotionTimers];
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
  NSDictionary *stopped = [self currentStateDictionary:NO];
  NSMutableDictionary *stoppedMut = [stopped mutableCopy];
  stoppedMut[@"visible"] = @NO;
  NSData *stoppedData = [NSJSONSerialization dataWithJSONObject:stoppedMut options:0 error:nil];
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
  NSMenuItem *feed = [[NSMenuItem alloc] initWithTitle:@"喂一碗白饭 · Feed Rice" action:@selector(menuFeed:) keyEquivalent:@""];
  feed.target = self; [menu addItem:feed];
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

- (void)pushSettingsState {
  if (!self.settingsWeb || !self.window) return;
  NSDictionary *state = @{
    @"visible": @(self.window.isVisible),
    @"scale": @(self.scale * 100.0),
    @"expression": self.expressionName ?: @"auto",
    @"language": self.languageName ?: @"zh",
    @"topmost": @(self.topmostEnabled),
    @"workStatusEnabled": @(self.workStatusEnabled),
    @"roamEnabled": @(self.roamEnabled),
    @"soundEnabled": @(self.soundEnabled),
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
    NSRect frame = NSMakeRect(0, 0, 420, 640);
    NSWindow *panel = [[NSWindow alloc] initWithContentRect:frame styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
    panel.opaque = NO;
    panel.backgroundColor = NSColor.clearColor;
    panel.hasShadow = YES;
    panel.level = NSFloatingWindowLevel;
    panel.releasedWhenClosed = NO;
    panel.movableByWindowBackground = YES;
    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    [config.userContentController addScriptMessageHandler:self name:@"settings"];
    WKWebView *webview = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 420, 640) configuration:config];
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
    [self pushFlagsToPetWeb];
  } else if ([type isEqualToString:@"visible"]) {
    if ([body[@"value"] boolValue]) [self showPet]; else [self hidePet];
  } else if ([type isEqualToString:@"topmost"]) {
    self.topmostEnabled = [body[@"value"] boolValue];
    self.window.level = self.topmostEnabled ? NSStatusWindowLevel : NSNormalWindowLevel;
    if (self.topmostEnabled) [self.window orderFrontRegardless];
    [self writeControlState];
  } else if ([type isEqualToString:@"workStatusEnabled"]) {
    self.workStatusEnabled = [body[@"value"] boolValue];
    [self writeControlState];
    [self pushFlagsToPetWeb];
  } else if ([type isEqualToString:@"roamEnabled"]) {
    self.roamEnabled = [body[@"value"] boolValue];
    if (!self.roamEnabled) [self cancelMotionTimers];
    [self writeControlState];
    [self pushFlagsToPetWeb];
  } else if ([type isEqualToString:@"soundEnabled"]) {
    self.soundEnabled = [body[@"value"] boolValue];
    [self writeControlState];
    [self pushFlagsToPetWeb];
  } else if ([type isEqualToString:@"action"]) {
    NSString *cmd = [body[@"value"] isKindOfClass:NSString.class] ? body[@"value"] : @"";
    if (cmd.length) [self runCommand:cmd];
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
  NSURLComponents *comp = [NSURLComponents componentsWithString:path];
  NSString *route = comp.path ?: path;
  NSMutableDictionary<NSString *, NSString *> *query = [NSMutableDictionary dictionary];
  for (NSURLQueryItem *item in comp.queryItems ?: @[]) {
    if (item.name.length && item.value != nil) query[item.name] = item.value;
  }
  if ([route isEqualToString:@"/show"]) [self showPet];
  else if ([route isEqualToString:@"/hide"]) [self hidePet];
  else if ([route isEqualToString:@"/toggle"]) [self togglePet:nil];
  else if ([route isEqualToString:@"/reset"]) [self resetPosition];
  else if ([route isEqualToString:@"/quit"]) [self menuQuit:nil];
  else if ([route isEqualToString:@"/language"]) {
    self.languageName = [query[@"value"] isEqualToString:@"en"] ? @"en" : @"zh";
    [self applyLanguageCommand:self.languageName];
    [self writeControlState];
    [self pushFlagsToPetWeb];
    [self pushSettingsState];
  }
  else if ([route isEqualToString:@"/scale"]) {
    double raw = [query[@"value"] doubleValue];
    if (raw > 3.0) raw = raw / 100.0;
    if (raw > 0.0) {
      [self applyScale:raw animated:YES];
      [self savePosition];
      [self writeControlState];
      [self pushSettingsState];
    }
  }
  else if ([route isEqualToString:@"/expression"]) {
    NSString *expr = query[@"value"];
    if (expr.length) {
      [self applyExpressionCommand:expr];
      [self writeControlState];
      [self pushSettingsState];
    }
  }
  else if ([route isEqualToString:@"/action"]) {
    NSString *act = query[@"value"];
    if ([act isEqualToString:@"reset"]) [self resetPosition];
    else if (act.length) [self runCommand:act];
  }
  else if ([route isEqualToString:@"/flags"]) {
    if (query[@"topmost"] != nil) {
      self.topmostEnabled = [query[@"topmost"] isEqualToString:@"true"] || [query[@"topmost"] isEqualToString:@"1"];
      self.window.level = self.topmostEnabled ? NSStatusWindowLevel : NSNormalWindowLevel;
      if (self.topmostEnabled && self.window.isVisible) [self.window orderFrontRegardless];
    }
    if (query[@"workStatusEnabled"] != nil) {
      self.workStatusEnabled = [query[@"workStatusEnabled"] isEqualToString:@"true"] || [query[@"workStatusEnabled"] isEqualToString:@"1"];
    }
    if (query[@"roamEnabled"] != nil) {
      self.roamEnabled = [query[@"roamEnabled"] isEqualToString:@"true"] || [query[@"roamEnabled"] isEqualToString:@"1"];
      if (!self.roamEnabled) [self cancelMotionTimers];
    }
    if (query[@"soundEnabled"] != nil) {
      self.soundEnabled = [query[@"soundEnabled"] isEqualToString:@"true"] || [query[@"soundEnabled"] isEqualToString:@"1"];
    }
    [self writeControlState];
    [self pushFlagsToPetWeb];
    [self pushSettingsState];
  }
  [self writeNativeState];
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
    NSString *method = parts.count > 0 ? parts[0] : @"GET";
    NSString *path = parts.count > 1 ? parts[1] : @"/";
    if ([method isEqualToString:@"OPTIONS"]) {
      const char *preflight = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Private-Network: true\r\nConnection: close\r\n\r\n";
      send(client, preflight, strlen(preflight), 0);
      close(client);
      continue;
    }
    if (![path hasPrefix:@"/state"]) [self handleControlPath:path];
    NSDictionary *state = [self currentStateDictionary:YES];
    NSData *payload = [NSJSONSerialization dataWithJSONObject:state options:0 error:nil];
    NSString *json = [[NSString alloc] initWithData:payload encoding:NSUTF8StringEncoding] ?: @"{\"ok\":true}";
    NSString *response = [NSString stringWithFormat:@"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Private-Network: true\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n%@", json];
    send(client, response.UTF8String, response.length, 0);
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
    @[@"喂一碗白饭 / Feed rice", NSStringFromSelector(@selector(menuFeed:))],
    @[@"来句碎碎念 / Chatter", NSStringFromSelector(@selector(menuWhisper:))],
    @[@"换一面 / Turn around", NSStringFromSelector(@selector(menuTurn:))],
    @[@"工作模式 / Work mode", NSStringFromSelector(@selector(menuWork:))],
    @[@"睡觉 · 叫醒 / Sleep · Wake", NSStringFromSelector(@selector(menuSleep:))],
  ];
  for (NSArray *item in items) {
    NSMenuItem *entry = [[NSMenuItem alloc] initWithTitle:item[0] action:NSSelectorFromString(item[1]) keyEquivalent:@""];
    entry.target = self;
    [menu addItem:entry];
  }
  [menu addItem:[NSMenuItem separatorItem]];

  NSMenuItem *workToggle = [[NSMenuItem alloc] initWithTitle:@"会话联动 / Follow DSH work" action:@selector(menuToggleWorkStatus:) keyEquivalent:@""];
  workToggle.target = self;
  workToggle.state = self.workStatusEnabled ? NSControlStateValueOn : NSControlStateValueOff;
  [menu addItem:workToggle];

  NSMenuItem *roamToggle = [[NSMenuItem alloc] initWithTitle:@"桌面溜达 / Desktop roam" action:@selector(menuToggleRoam:) keyEquivalent:@""];
  roamToggle.target = self;
  roamToggle.state = self.roamEnabled ? NSControlStateValueOn : NSControlStateValueOff;
  [menu addItem:roamToggle];

  NSMenuItem *soundToggle = [[NSMenuItem alloc] initWithTitle:@"互动音效 / Click sound" action:@selector(menuToggleSound:) keyEquivalent:@""];
  soundToggle.target = self;
  soundToggle.state = self.soundEnabled ? NSControlStateValueOn : NSControlStateValueOff;
  [menu addItem:soundToggle];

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
  NSTimeInterval now = [NSDate timeIntervalSinceReferenceDate];
  CGFloat dx = mouse.x - self.dragMouse.x;
  CGFloat dy = mouse.y - self.dragMouse.y;
  if (fabs(dx) + fabs(dy) > 4) self.dragMoved = YES;

  NSTimeInterval dt = now - self.prevDragTime;
  if (dt > 0.002) {
    CGFloat instVx = (mouse.x - self.prevDragMouse.x) / dt;
    CGFloat instVy = (mouse.y - self.prevDragMouse.y) / dt;
    if (fabs(mouse.x - self.prevDragMouse.x) + fabs(mouse.y - self.prevDragMouse.y) > 0.5) {
      self.lastMoveTime = now;
    }
    self.velX = self.velX * 0.45 + instVx * 0.55;
    self.velY = self.velY * 0.45 + instVy * 0.55;
    self.prevDragMouse = mouse;
    self.prevDragTime = now;
  }

  self.lastDx = dx;
  NSRect frame = self.window.frame;
  frame.origin.x = self.dragOrigin.x + dx;
  frame.origin.y = self.dragOrigin.y + dy;
  [self.window setFrameOrigin:frame.origin];
}

- (void)notifyImpactSide:(NSString *)side speed:(CGFloat)speed {
  NSTimeInterval now = [NSDate timeIntervalSinceReferenceDate];
  if (now - self.lastImpactTime < 0.35 || !self.web) return;
  self.lastImpactTime = now;
  NSString *js = [NSString stringWithFormat:@"window.__chanPetImpact && window.__chanPetImpact({side:'%@',speed:%.0f})", side, speed];
  [self.web evaluateJavaScript:js completionHandler:nil];
}

- (void)startThrowPhysicsIfFlicked {
  NSTimeInterval now = [NSDate timeIntervalSinceReferenceDate];
  // If user paused their pointer (>95ms) before letting go, respect exact placement without tossing.
  if (now - self.lastMoveTime > 0.095) {
    [self savePosition];
    return;
  }
  CGFloat speed = hypot(self.velX, self.velY);
  if (speed < 340.0) {
    [self savePosition];
    return;
  }
  // Cap maximum throw speed so she stays controllable
  CGFloat maxSpeed = 2600.0;
  if (speed > maxSpeed) {
    CGFloat ratio = maxSpeed / speed;
    self.velX *= ratio;
    self.velY *= ratio;
  }
  self.lastPhysicsTime = now;
  [self.physicsTimer invalidate];
  self.physicsTimer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 60.0 target:self selector:@selector(onPhysicsTick:) userInfo:nil repeats:YES];
}

- (void)onPhysicsTick:(NSTimer *)timer {
  if (!self.window) { [self cancelMotionTimers]; return; }
  NSTimeInterval now = [NSDate timeIntervalSinceReferenceDate];
  CGFloat dt = (CGFloat)fmin(0.04, fmax(0.001, now - self.lastPhysicsTime));
  self.lastPhysicsTime = now;

  NSRect area = (self.window.screen ?: NSScreen.mainScreen).visibleFrame;
  NSRect frame = self.window.frame;
  CGFloat minX = area.origin.x;
  CGFloat maxX = NSMaxX(area) - frame.size.width;
  CGFloat minY = area.origin.y;
  CGFloat maxY = NSMaxY(area) - frame.size.height;

  // Apply gentle gravity toward screen bottom + air drag
  self.velY -= 1480.0 * dt;
  self.velX *= pow(0.88, dt * 60.0 * 0.04);

  CGFloat nx = frame.origin.x + self.velX * dt;
  CGFloat ny = frame.origin.y + self.velY * dt;
  CGFloat restitution = 0.66;

  if (nx < minX) {
    nx = minX;
    CGFloat hit = fabs(self.velX);
    self.velX = fabs(self.velX) * restitution;
    if (hit > 360.0) [self notifyImpactSide:@"left" speed:hit];
  } else if (nx > maxX) {
    nx = maxX;
    CGFloat hit = fabs(self.velX);
    self.velX = -fabs(self.velX) * restitution;
    if (hit > 360.0) [self notifyImpactSide:@"right" speed:hit];
  }

  if (ny > maxY) {
    ny = maxY;
    CGFloat hit = fabs(self.velY);
    self.velY = -fabs(self.velY) * restitution;
    if (hit > 380.0) [self notifyImpactSide:@"top" speed:hit];
  } else if (ny <= minY) {
    ny = minY;
    CGFloat hit = fabs(self.velY);
    if (hit > 210.0) {
      self.velY = hit * (restitution * 0.78);
      if (hit > 460.0) [self notifyImpactSide:@"bottom" speed:hit];
    } else {
      self.velY = 0;
    }
    // Ground friction while sliding along bottom
    self.velX *= fmax(0.0, 1.0 - 4.2 * dt);
  }

  [self.window setFrameOrigin:NSMakePoint(nx, ny)];

  BOOL onFloor = fabs(ny - minY) < 1.5;
  if (onFloor && fabs(self.velY) < 22.0 && fabs(self.velX) < 26.0) {
    [self.physicsTimer invalidate];
    self.physicsTimer = nil;
    [self savePosition];
  }
}

- (void)startRoamByDx:(CGFloat)dx durationMs:(CGFloat)durationMs {
  if (!self.window || !self.roamEnabled || self.dragTimer || self.physicsTimer) return;
  [self.roamTimer invalidate];
  NSRect area = (self.window.screen ?: NSScreen.mainScreen).visibleFrame;
  NSRect frame = self.window.frame;
  CGFloat minX = area.origin.x + 8.0;
  CGFloat maxX = fmax(minX, NSMaxX(area) - frame.size.width - 8.0);
  CGFloat rawTarget = frame.origin.x + dx;
  CGFloat clamped = fmax(minX, fmin(maxX, rawTarget));
  self.roamHitEdge = fabs(clamped - rawTarget) > 4.0;
  if (fabs(clamped - frame.origin.x) < 14.0) {
    if (self.web) {
      [self.web evaluateJavaScript:@"window.__chanPetRoamDone && window.__chanPetRoamDone({moved:false,hitEdge:true})" completionHandler:nil];
    }
    return;
  }
  self.roamStartX = frame.origin.x;
  self.roamTargetX = clamped;
  self.roamStartTime = [NSDate timeIntervalSinceReferenceDate];
  self.roamDuration = fmax(0.45, fmin(4.5, durationMs / 1000.0));
  self.roamTimer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 60.0 target:self selector:@selector(onRoamTick:) userInfo:nil repeats:YES];
}

- (void)onRoamTick:(NSTimer *)timer {
  if (!self.window) { [self cancelMotionTimers]; return; }
  NSTimeInterval elapsed = [NSDate timeIntervalSinceReferenceDate] - self.roamStartTime;
  CGFloat t = (CGFloat)fmin(1.0, fmax(0.0, elapsed / self.roamDuration));
  // Smooth cosine ease-in-out stroll
  CGFloat eased = 0.5 - 0.5 * cos(t * M_PI);
  CGFloat x = self.roamStartX + (self.roamTargetX - self.roamStartX) * eased;
  [self.window setFrameOrigin:NSMakePoint(x, self.window.frame.origin.y)];
  if (t >= 1.0) {
    [self.roamTimer invalidate];
    self.roamTimer = nil;
    [self savePosition];
    if (self.web) {
      NSString *js = [NSString stringWithFormat:@"window.__chanPetRoamDone && window.__chanPetRoamDone({moved:true,hitEdge:%@})", self.roamHitEdge ? @"true" : @"false"];
      [self.web evaluateJavaScript:js completionHandler:nil];
    }
  }
}

- (void)userContentController:(WKUserContentController *)userContentController didReceiveScriptMessage:(WKScriptMessage *)message {
  NSDictionary *body = [message.body isKindOfClass:NSDictionary.class] ? message.body : @{};
  if ([message.name isEqualToString:@"settings"]) {
    [self handleSettingsMessage:body];
    return;
  }
  NSString *type = body[@"type"];
  if ([type isEqualToString:@"dragStart"]) {
    [self cancelMotionTimers];
    self.dragMouse = [NSEvent mouseLocation];
    self.prevDragMouse = self.dragMouse;
    self.prevDragTime = [NSDate timeIntervalSinceReferenceDate];
    self.lastMoveTime = 0;
    self.velX = 0;
    self.velY = 0;
    self.dragOrigin = self.window.frame.origin;
    self.dragMoved = NO;
    self.lastDx = 0;
    [self.dragTimer invalidate];
    self.dragTimer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 60.0 target:self selector:@selector(onDragTick:) userInfo:nil repeats:YES];
  } else if ([type isEqualToString:@"dragEnd"]) {
    [self.dragTimer invalidate];
    self.dragTimer = nil;
    NSString *direction = self.lastDx < 0 ? @"left" : self.lastDx > 0 ? @"right" : @"none";
    NSString *js = [NSString stringWithFormat:@"window.__chanPetResult && window.__chanPetResult({moved:%@,direction:'%@'})", self.dragMoved ? @"true" : @"false", direction];
    [self.web evaluateJavaScript:js completionHandler:nil];
    if (self.dragMoved) [self startThrowPhysicsIfFlicked];
    else [self savePosition];
  } else if ([type isEqualToString:@"roamStep"]) {
    CGFloat dx = [body[@"dx"] doubleValue];
    CGFloat durationMs = [body[@"durationMs"] doubleValue] ?: 1800.0;
    [self startRoamByDx:dx durationMs:durationMs];
  } else if ([type isEqualToString:@"roamStop"]) {
    [self.roamTimer invalidate];
    self.roamTimer = nil;
    [self savePosition];
  } else if ([type isEqualToString:@"menu"]) {
    [self showMenu];
  } else if ([type isEqualToString:@"resize"]) {
    CGFloat factor = [body[@"direction"] isEqualToString:@"in"] ? 1.08 : (1.0 / 1.08);
    [self applyScale:self.scale * factor animated:NO];
    [self savePosition];
  } else if ([type isEqualToString:@"resizeStart"]) {
    [self cancelMotionTimers];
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
