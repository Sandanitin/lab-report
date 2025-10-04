import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeftIcon,
  DocumentTextIcon,
  ArrowDownTrayIcon,
  UserIcon,
  CalendarIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/LoadingSpinner';
import { formatDistanceToNow } from 'date-fns';
import api from '../utils/api';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const ReportDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    fetchReport();
  }, [id]);

  const fetchReport = async () => {
    try {
      setLoading(true);
      const response = await api.get(`/reports/${id}`);
      const reportData = response.data.report;
      setReport(reportData);
      setNotes(reportData.doctorNotes || '');
    } catch (error) {
      console.error('Failed to fetch report:', error);
      toast.error('Failed to load report');
      navigate('/reports');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!hasRole(['doctor', 'admin'])) return;

    try {
      setSavingNotes(true);
      await api.put(`/reports/${id}`, { doctorNotes: notes });
      toast.success('Notes saved successfully');
      fetchReport(); // Refresh to get updated data
    } catch (error) {
      console.error('Failed to save notes:', error);
      toast.error('Failed to save notes');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDownload = async () => {
    try {
      const response = await api.post(`/reports/${id}/download`, {}, {
        responseType: 'blob'
      });
      
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = report.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      toast.success('File downloaded successfully');
    } catch (error) {
      console.error('Download failed:', error);
      toast.error('Failed to download file');
    }
  };


  if (loading) {
    return (
      <div className="min-h-96 flex items-center justify-center">
        <LoadingSpinner size="large" text="Loading report..." />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="text-center py-12">
        <DocumentTextIcon className="mx-auto h-12 w-12 text-gray-400" />
        <h3 className="mt-2 text-sm font-medium text-gray-900">Report not found</h3>
        <p className="mt-1 text-sm text-gray-500">The requested report could not be found.</p>
      </div>
    );
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-800';
      case 'reviewed': return 'bg-blue-100 text-blue-800';
      case 'interpreted': return 'bg-purple-100 text-purple-800';
      case 'processing': return 'bg-yellow-100 text-yellow-800';
      case 'uploaded': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getUrgencyColor = (urgencyLevel) => {
    switch (urgencyLevel) {
      case 'critical': return 'bg-red-100 text-red-800';
      case 'high': return 'bg-orange-100 text-orange-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      case 'low': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-lg shadow-sm border border-gray-200 p-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/reports')}
              className="p-2 rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <ArrowLeftIcon className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Report Details
              </h1>
              <p className="text-gray-600">Patient: {report.patientName}</p>
            </div>
          </div>
          
          <div className="flex space-x-2">
            {hasRole(['doctor', 'admin']) && (
              <>
                <button
                  onClick={handleDownload}
                  className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
                  Download
                </button>
              </>
            )}
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Report Information */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="lg:col-span-2 space-y-6"
        >
          {/* Basic Info */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Patient Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-500">Patient Name</label>
                <p className="mt-1 text-sm text-gray-900">{report.patientName}</p>
              </div>
              {report.patientId && (
                <div>
                  <label className="block text-sm font-medium text-gray-500">Patient ID</label>
                  <p className="mt-1 text-sm text-gray-900">{report.patientId}</p>
                </div>
              )}
              {report.patientAge && (
                <div>
                  <label className="block text-sm font-medium text-gray-500">Age</label>
                  <p className="mt-1 text-sm text-gray-900">{report.patientAge} years</p>
                </div>
              )}
              {report.patientGender && (
                <div>
                  <label className="block text-sm font-medium text-gray-500">Gender</label>
                  <p className="mt-1 text-sm text-gray-900 capitalize">{report.patientGender}</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-500">Report Type</label>
                <p className="mt-1 text-sm text-gray-900 capitalize">
                  {report.reportType.replace('_', ' ')}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-500">Priority</label>
                <p className="mt-1 text-sm text-gray-900 capitalize">{report.priority}</p>
              </div>
            </div>
          </div>

          {/* AI Interpretation */}
          {report.interpretationSummary && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-medium text-gray-900 mb-4">AI Interpretation</h2>
              
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className={clsx(
                    'inline-flex items-center px-3 py-1 rounded-full text-sm font-medium',
                    getUrgencyColor(report.interpretationSummary.urgencyLevel)
                  )}>
                    {report.interpretationSummary.urgencyLevel?.toUpperCase()} PRIORITY
                  </span>
                  <span className="text-sm text-gray-500">
                    Confidence: {report.interpretationSummary.confidence}%
                  </span>
                </div>

                {report.interpretationSummary.keyFindings && 
                 report.interpretationSummary.keyFindings.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-900 mb-2">Key Findings</h3>
                    <ul className="list-disc list-inside space-y-1 text-sm text-gray-700">
                      {report.interpretationSummary.keyFindings.map((finding, index) => (
                        <li key={index}>{finding}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {report.interpretationSummary.recommendations && 
                 report.interpretationSummary.recommendations.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-900 mb-2">Recommendations</h3>
                    <ul className="list-disc list-inside space-y-1 text-sm text-gray-700">
                      {report.interpretationSummary.recommendations.map((rec, index) => (
                        <li key={index}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {report.interpretationSummary.text && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-900 mb-2">Full Analysis</h3>
                    <div className="bg-gray-50 rounded-md p-4">
                      <pre className="text-sm text-gray-700 whitespace-pre-wrap">
                        {report.interpretationSummary.text}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Doctor Notes */}
          {hasRole(['doctor', 'admin']) && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-medium text-gray-900 mb-4">Doctor's Notes</h2>
              <div className="space-y-4">
                <textarea
                  rows={6}
                  className="block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
                  placeholder="Add your notes about this report..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <div className="flex justify-end">
                  <button
                    onClick={handleSaveNotes}
                    disabled={savingNotes}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {savingNotes ? (
                      <LoadingSpinner size="small" color="white" />
                    ) : (
                      'Save Notes'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </motion.div>

        {/* Sidebar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="space-y-6"
        >
          {/* Status & Metadata */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Report Status</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Status</span>
                <span className={clsx(
                  'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
                  getStatusColor(report.status)
                )}>
                  {report.status}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">File Size</span>
                <span className="text-sm text-gray-900">{report.fileSizeFormatted}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">File Type</span>
                <span className="text-sm text-gray-900 uppercase">{report.fileType}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Downloads</span>
                <span className="text-sm text-gray-900">{report.downloadCount || 0}</span>
              </div>
            </div>
          </div>

          {/* Timeline */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Timeline</h3>
            <div className="space-y-3">
              <div className="flex items-start space-x-3">
                <div className="flex-shrink-0">
                  <CalendarIcon className="h-5 w-5 text-gray-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Uploaded</p>
                  <p className="text-xs text-gray-500">
                    {formatDistanceToNow(new Date(report.createdAt), { addSuffix: true })}
                  </p>
                  <p className="text-xs text-gray-500">
                    by {report.uploaderId?.name || 'Unknown'}
                  </p>
                </div>
              </div>
              
              {report.interpretationSummary?.generatedAt && (
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0">
                    <DocumentTextIcon className="h-5 w-5 text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">AI Interpreted</p>
                    <p className="text-xs text-gray-500">
                      {formatDistanceToNow(new Date(report.interpretationSummary.generatedAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              )}

              {report.reviewedAt && (
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0">
                    <UserIcon className="h-5 w-5 text-green-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">Reviewed</p>
                    <p className="text-xs text-gray-500">
                      {formatDistanceToNow(new Date(report.reviewedAt), { addSuffix: true })}
                    </p>
                    <p className="text-xs text-gray-500">
                      by Dr. {report.reviewedBy?.name || 'Unknown'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default ReportDetails;
