import fs from 'fs';
import path from 'path';
import pdfParse from 'pdf-parse';
import Tesseract from 'tesseract.js';
import Report from '../models/Report.js';
import logger from './logger.js';

// Medical keywords and patterns for analysis
const MEDICAL_KEYWORDS = {
  critical: [
    'critical', 'emergency', 'urgent', 'severe', 'acute', 'life-threatening',
    'immediate attention', 'hospital admission', 'abnormal', 'high risk'
  ],
  high: [
    'elevated', 'increased', 'decreased significantly', 'abnormal values',
    'requires follow-up', 'monitor closely', 'concerning', 'outside normal range'
  ],
  medium: [
    'slightly elevated', 'borderline', 'mild', 'minor irregularity',
    'recommend retest', 'follow-up recommended'
  ],
  low: [
    'normal', 'within range', 'healthy', 'no abnormalities detected',
    'routine follow-up', 'stable condition'
  ]
};

const CONDITION_PATTERNS = {
  diabetes: ['glucose', 'blood sugar', 'hba1c', 'diabetes', 'insulin'],
  cardiovascular: ['cholesterol', 'blood pressure', 'heart', 'cardiac', 'ecg', 'ekg'],
  kidney: ['creatinine', 'kidney', 'renal', 'urea', 'protein in urine'],
  liver: ['liver', 'hepatic', 'alt', 'ast', 'bilirubin'],
  infection: ['infection', 'bacteria', 'virus', 'inflammatory', 'fever'],
  blood: ['hemoglobin', 'hematocrit', 'blood count', 'anemia', 'platelets']
};

const ABNORMAL_VALUE_PATTERNS = [
  /(\d+\.?\d*)\s*(mg\/dl|mmol\/l|g\/dl|%|bpm|mmhg)/gi,
  /(high|low|elevated|decreased|increased|abnormal|critical)/gi,
  /(positive|negative|detected|not detected)/gi
];

/**
 * Extract text from PDF files
 */
const extractTextFromPDF = async (filePath) => {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    return data.text;
  } catch (error) {
    logger.error(`PDF text extraction failed: ${error.message}`);
    throw new Error('Failed to extract text from PDF');
  }
};

/**
 * Extract text from images using OCR
 */
const extractTextFromImage = async (filePath) => {
  try {
    const { data: { text } } = await Tesseract.recognize(filePath, 'eng', {
      logger: m => logger.debug(`OCR Progress: ${m.status} - ${m.progress}`),
      tessedit_pageseg_mode: Tesseract.PSM.AUTO,
      tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:/()[]- '
    });
    return text;
  } catch (error) {
    logger.error(`OCR text extraction failed: ${error.message}`);
    throw new Error('Failed to extract text from image');
  }
};

/**
 * Analyze text for medical insights
 */
const analyzeText = (text) => {
  const analysis = {
    keyFindings: [],
    recommendations: [],
    urgencyLevel: 'medium',
    confidence: 0,
    detectedConditions: [],
    abnormalValues: []
  };

  const textLower = text.toLowerCase();
  const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 0);

  // Detect urgency level
  let urgencyScore = 0;
  
  for (const [level, keywords] of Object.entries(MEDICAL_KEYWORDS)) {
    const matches = keywords.filter(keyword => 
      textLower.includes(keyword.toLowerCase())
    ).length;
    
    if (matches > 0) {
      switch (level) {
        case 'critical':
          urgencyScore += matches * 4;
          break;
        case 'high':
          urgencyScore += matches * 3;
          break;
        case 'medium':
          urgencyScore += matches * 2;
          break;
        case 'low':
          urgencyScore += matches * 1;
          break;
      }
    }
  }

  // Determine urgency level based on score
  if (urgencyScore >= 8) {
    analysis.urgencyLevel = 'critical';
    analysis.confidence = Math.min(95, 60 + urgencyScore * 2);
  } else if (urgencyScore >= 5) {
    analysis.urgencyLevel = 'high';
    analysis.confidence = Math.min(90, 50 + urgencyScore * 3);
  } else if (urgencyScore >= 2) {
    analysis.urgencyLevel = 'medium';
    analysis.confidence = Math.min(85, 40 + urgencyScore * 5);
  } else {
    analysis.urgencyLevel = 'low';
    analysis.confidence = Math.min(80, 30 + urgencyScore * 10);
  }

  // Detect medical conditions
  for (const [condition, keywords] of Object.entries(CONDITION_PATTERNS)) {
    const matches = keywords.filter(keyword => 
      textLower.includes(keyword.toLowerCase())
    );
    
    if (matches.length > 0) {
      analysis.detectedConditions.push({
        condition,
        keywords: matches,
        confidence: Math.min(90, matches.length * 20)
      });
    }
  }

  // Extract abnormal values
  ABNORMAL_VALUE_PATTERNS.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) {
      analysis.abnormalValues.push(...matches);
    }
  });

  // Generate key findings
  sentences.forEach(sentence => {
    const sentenceLower = sentence.toLowerCase();
    
    // Look for important medical terms
    MEDICAL_KEYWORDS.critical.forEach(keyword => {
      if (sentenceLower.includes(keyword.toLowerCase())) {
        analysis.keyFindings.push(sentence.trim());
      }
    });
    
    MEDICAL_KEYWORDS.high.forEach(keyword => {
      if (sentenceLower.includes(keyword.toLowerCase())) {
        analysis.keyFindings.push(sentence.trim());
      }
    });
  });

  // Remove duplicates and limit findings
  analysis.keyFindings = [...new Set(analysis.keyFindings)].slice(0, 5);

  // Generate recommendations based on findings
  if (analysis.urgencyLevel === 'critical') {
    analysis.recommendations.push('Immediate medical attention required');
    analysis.recommendations.push('Contact emergency services if symptoms worsen');
  } else if (analysis.urgencyLevel === 'high') {
    analysis.recommendations.push('Schedule follow-up appointment with physician');
    analysis.recommendations.push('Monitor symptoms closely');
  } else if (analysis.urgencyLevel === 'medium') {
    analysis.recommendations.push('Routine follow-up recommended');
    analysis.recommendations.push('Discuss results with healthcare provider');
  } else {
    analysis.recommendations.push('Continue regular health monitoring');
    analysis.recommendations.push('Maintain current health regimen');
  }

  // Add condition-specific recommendations
  analysis.detectedConditions.forEach(condition => {
    switch (condition.condition) {
      case 'diabetes':
        analysis.recommendations.push('Monitor blood glucose levels regularly');
        break;
      case 'cardiovascular':
        analysis.recommendations.push('Consider lifestyle modifications for heart health');
        break;
      case 'kidney':
        analysis.recommendations.push('Stay hydrated and monitor kidney function');
        break;
      case 'liver':
        analysis.recommendations.push('Avoid alcohol and monitor liver enzymes');
        break;
      case 'infection':
        analysis.recommendations.push('Complete prescribed antibiotic course if applicable');
        break;
    }
  });

  // Remove duplicates and limit recommendations
  analysis.recommendations = [...new Set(analysis.recommendations)].slice(0, 5);

  return analysis;
};

/**
 * Generate interpretation summary text
 */
const generateSummary = (analysis, text) => {
  let summary = 'Automated Analysis Summary:\n\n';

  // Add urgency assessment
  summary += `Urgency Level: ${analysis.urgencyLevel.toUpperCase()}\n`;
  summary += `Confidence Score: ${analysis.confidence}%\n\n`;

  // Add detected conditions
  if (analysis.detectedConditions.length > 0) {
    summary += 'Detected Medical Areas:\n';
    analysis.detectedConditions.forEach(condition => {
      summary += `- ${condition.condition.charAt(0).toUpperCase() + condition.condition.slice(1)}\n`;
    });
    summary += '\n';
  }

  // Add key findings
  if (analysis.keyFindings.length > 0) {
    summary += 'Key Findings:\n';
    analysis.keyFindings.forEach(finding => {
      summary += `- ${finding}\n`;
    });
    summary += '\n';
  }

  // Add abnormal values
  if (analysis.abnormalValues.length > 0) {
    summary += 'Notable Values:\n';
    analysis.abnormalValues.slice(0, 5).forEach(value => {
      summary += `- ${value}\n`;
    });
    summary += '\n';
  }

  // Add recommendations
  if (analysis.recommendations.length > 0) {
    summary += 'Recommendations:\n';
    analysis.recommendations.forEach(rec => {
      summary += `- ${rec}\n`;
    });
  }

  summary += '\n⚠️ This is an automated analysis and should not replace professional medical advice.';

  return summary;
};

/**
 * Main function to interpret a medical report
 */
export const interpretReport = async (reportId, filePath) => {
  try {
    logger.info(`Starting interpretation for report ${reportId}`);

    // Get report details
    const report = await Report.findById(reportId);
    if (!report) {
      throw new Error('Report not found');
    }

    let extractedText = '';
    const fileExtension = path.extname(filePath).toLowerCase();

    // Extract text based on file type
    if (fileExtension === '.pdf') {
      extractedText = await extractTextFromPDF(filePath);
    } else if (['.jpg', '.jpeg', '.png'].includes(fileExtension)) {
      extractedText = await extractTextFromImage(filePath);
    } else {
      throw new Error('Unsupported file type for interpretation');
    }

    if (!extractedText || extractedText.trim().length < 10) {
      throw new Error('Insufficient text extracted from report');
    }

    logger.info(`Extracted ${extractedText.length} characters from report`);

    // Analyze the extracted text
    const analysis = analyzeText(extractedText);
    
    // Generate summary
    const summaryText = generateSummary(analysis, extractedText);

    // Prepare interpretation result
    const interpretation = {
      text: summaryText,
      keyFindings: analysis.keyFindings,
      recommendations: analysis.recommendations,
      urgencyLevel: analysis.urgencyLevel,
      confidence: analysis.confidence,
      generatedAt: new Date(),
      generatedBy: 'ai',
      metadata: {
        extractedTextLength: extractedText.length,
        detectedConditions: analysis.detectedConditions,
        abnormalValues: analysis.abnormalValues
      }
    };

    logger.info(`Interpretation completed for report ${reportId} with ${analysis.urgencyLevel} urgency`);

    return interpretation;
  } catch (error) {
    logger.error(`Interpretation failed for report ${reportId}: ${error.message}`);
    throw error;
  }
};

/**
 * Bulk reinterpret reports (for maintenance/improvement)
 */
export const bulkReinterpret = async (reportIds) => {
  const results = [];
  
  for (const reportId of reportIds) {
    try {
      const report = await Report.findById(reportId);
      if (!report) {
        results.push({ reportId, success: false, error: 'Report not found' });
        continue;
      }

      const filePath = path.join(__dirname, '..', report.fileURL);
      if (!fs.existsSync(filePath)) {
        results.push({ reportId, success: false, error: 'File not found' });
        continue;
      }

      const interpretation = await interpretReport(reportId, filePath);
      
      await Report.findByIdAndUpdate(reportId, {
        interpretationSummary: interpretation,
        status: 'interpreted'
      });

      results.push({ reportId, success: true, interpretation });
    } catch (error) {
      results.push({ reportId, success: false, error: error.message });
    }
  }

  return results;
};

export default {
  interpretReport,
  bulkReinterpret,
  extractTextFromPDF,
  extractTextFromImage,
  analyzeText
};
