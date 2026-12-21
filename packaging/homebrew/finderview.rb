cask "finderview" do
  arch arm: "aarch64", intel: "x64"

  version "2.0.0"
  sha256 arm:   :no_check,
         intel: :no_check

  url "https://github.com/Jraucog/finderview/releases/download/v#{version}/FinderView_#{version}_#{arch}.dmg"
  name "FinderView"
  desc "Blazing-fast, ultra-lightweight macOS file manager powered by Rust and Tauri v2"
  homepage "https://github.com/Jraucog/finderview"

  depends_on macos: ">= :big_sur"

  app "FinderView.app"

  zap trash: [
    "~/Library/Application Support/com.joe.finderview",
    "~/Library/Caches/com.joe.finderview",
    "~/Library/Preferences/com.joe.finderview.plist",
    "~/Library/WebKit/com.joe.finderview",
  ]
end
