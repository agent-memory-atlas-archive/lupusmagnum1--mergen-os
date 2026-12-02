import 'dart:convert';
import 'dart:io';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:record/record.dart';

class AudioService {
  final AudioRecorder _recorder;
  final AudioPlayer _player;
  bool _isRecording = false;

  AudioService({
    AudioRecorder? recorder,
    AudioPlayer? player,
  })  : _recorder = recorder ?? AudioRecorder(),
        _player = player ?? AudioPlayer();

  bool get isRecording => _isRecording;

  Future<bool> hasPermission() async {
    return await _recorder.hasPermission();
  }

  Future<String?> startRecording({String? targetPath}) async {
    final permitted = await hasPermission();
    if (!permitted) return null;

    final path = targetPath ?? '${Directory.systemTemp.path}/nixy_voice_${DateTime.now().millisecondsSinceEpoch}.wav';
    await _recorder.start(
      const RecordConfig(encoder: AudioEncoder.wav, sampleRate: 16000, numChannels: 1),   // sunucu STT'si WAV bekler (m4a/webm cozulemiyordu)
      path: path,
    );
    _isRecording = true;
    return path;
  }

  Future<String?> stopRecording() async {
    if (!_isRecording) return null;
    final path = await _recorder.stop();
    _isRecording = false;
    return path;
  }

  Future<void> playAudio(String urlOrPath) async {
    await _player.stop();
    if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://')) {
      await _player.play(UrlSource(urlOrPath));
    } else {
      await _player.play(DeviceFileSource(urlOrPath));
    }
  }

  Future<void> stopAudio() async {
    await _player.stop();
  }

  Future<void> stopPlayback() => stopAudio();

  Future<void> playBase64(String base64Str, {VoidCallback? onComplete}) async {
    await stopAudio();
    try {
      final bytes = base64Decode(base64Str);
      final tempFile = File('${Directory.systemTemp.path}/nixy_tts_${DateTime.now().millisecondsSinceEpoch}.wav');
      await tempFile.writeAsBytes(bytes);
      if (onComplete != null) {
        _player.onPlayerComplete.first.then((_) => onComplete());
      }
      await playAudio(tempFile.path);
    } catch (_) {
      onComplete?.call();
    }
  }

  void dispose() {
    _recorder.dispose();
    _player.dispose();
  }
}
